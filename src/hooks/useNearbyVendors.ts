import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { haversineM } from "@/lib/geo";
import { useDeliveryLocation, type DeliveryLocation } from "@/hooks/useDeliveryLocation";
import type { Country } from "@/hooks/useCountry";

/**
 * Approved vendors near the customer, nearest first.
 *
 * Runs `vendors_near()` in Postgres when that function exists, and degrades
 * cleanly when it does not:
 *
 *   "nearby"       — distance-filtered and distance-sorted (RPC or client-side)
 *   "country-wide" — no location, or no vendor has coordinates yet: the old
 *                    behaviour, flagged honestly so the UI can say so
 *
 * The client-side path exists so the app keeps working before the geolocation
 * migration is applied. It is not the intended steady state — it fetches every
 * approved vendor in the market to filter in the browser.
 */

export type NearbyMode = "nearby" | "country-wide";

/** Mirrors the `vendor_type` enum — `.eq("type", …)` won't accept a bare string. */
export type VendorTypeFilter = "restaurant" | "chef" | "grocery";

export type NearbyVendor = Record<string, any> & {
  id: string;
  distance_km: number | null;
};

export const DEFAULT_RADIUS_KM = 15;
/** "Browse anyway" — wide enough to cover a whole metro and then some. */
export const WIDE_RADIUS_KM = 75;

/** Fallbacks matching the defaults in the vendors_near() migration. */
function defaultVendorRadiusKm(type: VendorTypeFilter | string | null | undefined) {
  if (type === "grocery") return 12;
  if (type === "chef") return 25;
  return 10;
}

function isMissingFunction(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "PGRST202" // PostgREST: function not found in schema cache
    || error.code === "42883" // Postgres: undefined_function
    || /vendors_near|function .* does not exist|schema cache/i.test(error.message ?? "")
  );
}

async function fetchNearby({
  location,
  country,
  type,
  radiusKm,
}: {
  location: DeliveryLocation | null;
  country: Country;
  type: VendorTypeFilter | null;
  radiusKm: number;
}): Promise<{ vendors: NearbyVendor[]; mode: NearbyMode }> {
  // No location yet — the country-wide list is all we can honestly show.
  if (!location) {
    return { vendors: await fetchCountryWide(country, type), mode: "country-wide" };
  }

  // 1) Preferred path: let Postgres do the distance work.
  const rpc = await supabase.rpc("vendors_near", {
    p_lat: location.lat,
    p_lng: location.lng,
    p_radius_km: radiusKm,
    p_country: country,
    p_type: type ?? undefined,
    p_limit: 60,
  });

  if (!rpc.error) {
    const rows = (rpc.data ?? []) as { id: string; distance_km: number }[];
    if (rows.length === 0) return { vendors: [], mode: "nearby" };

    const distanceById = new Map(rows.map((r) => [r.id, Number(r.distance_km)]));
    const { data, error } = await supabase
      .from("vendors")
      .select("*")
      .in("id", rows.map((r) => r.id));
    if (error) throw error;

    const vendors = (data ?? [])
      .map((v: any) => ({ ...v, distance_km: distanceById.get(v.id) ?? null }))
      .sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
    return { vendors, mode: "nearby" };
  }

  if (!isMissingFunction(rpc.error)) throw rpc.error;

  // 2) Fallback: the migration hasn't been applied. Filter in the browser.
  console.warn(
    "[location] vendors_near() is unavailable — falling back to client-side distance. Apply the vendor geolocation migration to fix this.",
  );
  const all = await fetchCountryWide(country, type);
  const withCoords = all.filter(
    (v: any) => typeof v.latitude === "number" && typeof v.longitude === "number",
  );

  // Nobody is geocoded yet — pretending to filter would just show an empty app.
  if (withCoords.length === 0) return { vendors: all, mode: "country-wide" };

  const here: [number, number] = [location.lat, location.lng];
  const vendors = withCoords
    .map((v: any) => ({
      ...v,
      distance_km: haversineM(here, [v.latitude, v.longitude]) / 1000,
    }))
    .filter((v) => v.distance_km <= radiusKm)
    .filter(
      (v: any) => v.distance_km <= (Number(v.delivery_radius_km) || defaultVendorRadiusKm(v.type)),
    )
    .sort((a, b) => a.distance_km - b.distance_km);

  return { vendors, mode: "nearby" };
}

/** The pre-location behaviour: every approved vendor in the market. */
async function fetchCountryWide(
  country: Country,
  type: VendorTypeFilter | null,
): Promise<NearbyVendor[]> {
  let q = supabase
    .from("vendors")
    .select("*")
    .eq("status", "approved")
    .eq("country", country)
    .order("is_featured", { ascending: false })
    .order("rating", { ascending: false });
  if (type) q = q.eq("type", type);

  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as any[]).map((v) => ({ ...v, distance_km: null }));
}

/**
 * Just the proximity facts: vendor id → distance in km, for everything that can
 * reach the customer. Search uses this to intersect with its text matches
 * rather than running its own distance query.
 *
 * Returns `null` when there is no location, or when neither the RPC nor any
 * geocoded vendor can answer — callers should treat that as "don't filter".
 */
async function fetchNearbyIndex({
  location,
  country,
  radiusKm,
}: {
  location: DeliveryLocation | null;
  country: Country;
  radiusKm: number;
}): Promise<Map<string, number> | null> {
  if (!location) return null;

  const rpc = await supabase.rpc("vendors_near", {
    p_lat: location.lat,
    p_lng: location.lng,
    p_radius_km: radiusKm,
    p_country: country,
    p_limit: 200,
  });

  if (!rpc.error) {
    const rows = (rpc.data ?? []) as { id: string; distance_km: number }[];
    return new Map(rows.map((r) => [r.id, Number(r.distance_km)]));
  }

  if (!isMissingFunction(rpc.error)) throw rpc.error;

  // Same fallback as the list: filter in the browser until the migration lands.
  const all = await fetchCountryWide(country, null);
  const here: [number, number] = [location.lat, location.lng];
  const index = new Map<string, number>();
  for (const v of all as any[]) {
    if (typeof v.latitude !== "number" || typeof v.longitude !== "number") continue;
    const km = haversineM(here, [v.latitude, v.longitude]) / 1000;
    const vendorRadius = Number(v.delivery_radius_km) || defaultVendorRadiusKm(v.type);
    if (km <= radiusKm && km <= vendorRadius) index.set(v.id, km);
  }
  // Nothing geocoded at all — don't pretend we filtered.
  return index.size === 0 ? null : index;
}

/**
 * Proximity index for the current delivery location, or null when we can't or
 * shouldn't filter by distance.
 */
export function useNearbyIndex({ country, enabled = true }: { country: Country; enabled?: boolean }) {
  const { location } = useDeliveryLocation();

  const query = useQuery({
    queryKey: [
      "nearby-index",
      country,
      location ? `${location.lat.toFixed(3)},${location.lng.toFixed(3)}` : "no-location",
    ],
    queryFn: () => fetchNearbyIndex({ location, country, radiusKm: DEFAULT_RADIUS_KM }),
    enabled: enabled && Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  return {
    index: enabled ? (query.data ?? null) : null,
    isLoading: query.isLoading,
    location,
  };
}

export function useNearbyVendors({
  country,
  type,
}: {
  country: Country;
  type: VendorTypeFilter | null;
}) {
  const { location } = useDeliveryLocation();
  const [widened, setWidened] = useState(false);
  const radiusKm = widened ? WIDE_RADIUS_KM : DEFAULT_RADIUS_KM;

  const query = useQuery({
    queryKey: [
      "nearby-vendors",
      country,
      type,
      radiusKm,
      location ? `${location.lat.toFixed(3)},${location.lng.toFixed(3)}` : "no-location",
    ],
    queryFn: () => fetchNearby({ location, country, type, radiusKm }),
  });

  const widen = useCallback(() => setWidened(true), []);

  return {
    vendors: query.data?.vendors ?? [],
    mode: query.data?.mode ?? "country-wide",
    isLoading: query.isLoading,
    error: query.error,
    hasLocation: Boolean(location),
    radiusKm,
    widened,
    widen,
  };
}

/** "2.4 km" / "800 m" — distance the way a person would say it. */
export function formatDistance(km: number | null | undefined): string | null {
  if (typeof km !== "number" || !Number.isFinite(km)) return null;
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}
