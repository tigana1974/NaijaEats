/**
 * Geo helpers for the rider / customer maps.
 *
 * Primary provider is Google (via our own server proxies at /api/geocode and
 * /api/directions, so the API key stays server-side). When Google isn't
 * configured or a call fails, we fall back to the free OpenStreetMap stack —
 * Nominatim for geocoding and the public OSRM server for routing — so the map
 * keeps working with no key. Geocoding results are cached in localStorage.
 */

export type LatLng = [number, number];

const GEO_CACHE_PREFIX = "geo:v1:";
// Session-scoped negative cache so a bad address doesn't get re-queried on
// every render, without permanently blacklisting it across sessions.
const failedThisSession = new Set<string>();

export async function geocodeAddress(
  address: string,
  countryCodes?: string,
): Promise<LatLng | null> {
  const query = address.trim();
  if (!query || failedThisSession.has(query)) return null;

  const cacheKey = GEO_CACHE_PREFIX + query.toLowerCase();
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached) as LatLng;
  } catch {
    /* corrupt cache entry — fall through to a fresh lookup */
  }

  // 1) Google (via our server proxy) — best accuracy, key stays server-side.
  try {
    const gp = new URLSearchParams({ q: query });
    if (countryCodes) gp.set("country", countryCodes);
    const gres = await fetch(`/api/geocode?${gp.toString()}`);
    if (gres.ok) {
      const gj = (await gres.json()) as { lat?: number; lng?: number };
      if (typeof gj.lat === "number" && typeof gj.lng === "number") {
        const point: LatLng = [gj.lat, gj.lng];
        try {
          localStorage.setItem(cacheKey, JSON.stringify(point));
        } catch {
          /* storage full — lookup still succeeded */
        }
        return point;
      }
    }
  } catch {
    /* fall through to Nominatim */
  }

  // 2) Fallback: OpenStreetMap Nominatim (free, no key).
  const params = new URLSearchParams({ format: "json", limit: "1", q: query });
  if (countryCodes) params.set("countrycodes", countryCodes);
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const results = (await res.json()) as { lat: string; lon: string }[];
    if (!results?.[0]) {
      failedThisSession.add(query);
      return null;
    }
    const point: LatLng = [Number(results[0].lat), Number(results[0].lon)];
    try {
      localStorage.setItem(cacheKey, JSON.stringify(point));
    } catch {
      /* storage full — lookup still succeeded */
    }
    return point;
  } catch {
    return null;
  }
}

/** A resolved place: coordinates plus the human-readable parts of the address. */
export type ResolvedPlace = {
  lat: number;
  lng: number;
  /** Short display label, e.g. "Lekki Phase 1, Lagos". */
  label: string;
  city: string | null;
  state: string | null;
  /** ISO-2 country code where known (NG, GB). */
  country: string | null;
};

/**
 * Coordinates → place. Used after a browser geolocation fix so we can show the
 * customer what we think we found and let them correct it.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<ResolvedPlace | null> {
  // 1) Google, via our server proxy.
  try {
    const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
    if (res.ok) {
      const j = (await res.json()) as Partial<ResolvedPlace> & { label?: string | null };
      if (typeof j.lat === "number" && typeof j.lng === "number") {
        return {
          lat: j.lat,
          lng: j.lng,
          label: shortLabel(j.label ?? null, j.city ?? null, j.state ?? null),
          city: j.city ?? null,
          state: j.state ?? null,
          country: normalizeCountry(j.country ?? null),
        };
      }
    }
  } catch {
    /* fall through to Nominatim */
  }

  // 2) Fallback: Nominatim reverse (free, no key).
  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(lat),
      lon: String(lng),
      zoom: "14",
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string>;
    };
    const a = j.address ?? {};
    const city = a.city || a.town || a.village || a.suburb || a.county || null;
    const state = a.state || null;
    return {
      lat,
      lng,
      label: shortLabel(j.display_name ?? null, city, state),
      city,
      state,
      country: normalizeCountry(a.country_code ? a.country_code.toUpperCase() : null),
    };
  } catch {
    return null;
  }
}

/**
 * Free-text place search for the "where" box — returns a handful of candidate
 * places rather than a single best guess, so the user picks.
 */
export async function searchPlaces(
  query: string,
  countryCodes?: string,
  limit = 5,
): Promise<ResolvedPlace[]> {
  const q = query.trim();
  if (q.length < 3) return [];

  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      limit: String(limit),
      addressdetails: "1",
      q,
    });
    if (countryCodes) params.set("countrycodes", countryCodes);
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    const results = (await res.json()) as {
      lat: string;
      lon: string;
      display_name?: string;
      address?: Record<string, string>;
    }[];
    return (results ?? []).map((r) => {
      const a = r.address ?? {};
      const city = a.city || a.town || a.village || a.suburb || a.county || null;
      const state = a.state || null;
      return {
        lat: Number(r.lat),
        lng: Number(r.lon),
        label: shortLabel(r.display_name ?? null, city, state),
        city,
        state,
        country: normalizeCountry(a.country_code ? a.country_code.toUpperCase() : null),
      };
    });
  } catch {
    return [];
  }
}

/**
 * Geocoders return the full postal chain ("12, Allen Avenue, Ikeja, Lagos,
 * 100271, Nigeria"). Keep the leading two parts — enough to recognise, short
 * enough for a header chip.
 */
function shortLabel(formatted: string | null, city: string | null, state: string | null) {
  if (formatted) {
    const parts = formatted
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 2) return parts.slice(0, 2).join(", ");
    if (parts.length) return parts.join(", ");
  }
  return [city, state].filter(Boolean).join(", ") || "Unknown location";
}

/** The app talks in NG / UK; geocoders say NG / GB. */
function normalizeCountry(code: string | null) {
  if (!code) return null;
  const upper = code.toUpperCase();
  if (upper === "GB" || upper === "UK") return "UK";
  return upper;
}

/**
 * Turn a vendor's address fields into the coordinate columns `vendors_near()`
 * searches on. Returns null when the address can't be resolved — callers should
 * still save the rest of the record; the vendor simply won't appear in
 * proximity results until their address can be placed.
 */
export async function geocodeVendorLocation(parts: {
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}): Promise<{ latitude: number; longitude: number; geocoded_at: string } | null> {
  const query = [parts.address_line, parts.city, parts.state]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(", ");
  if (!query) return null;

  const countryCodes = parts.country === "UK" ? "gb" : parts.country === "NG" ? "ng" : undefined;
  const point = await geocodeAddress(query, countryCodes);
  if (!point) return null;

  return { latitude: point[0], longitude: point[1], geocoded_at: new Date().toISOString() };
}

export type RouteStep = {
  /** Human instruction, e.g. "Turn left onto Allen Avenue". */
  instruction: string;
  /** Where the maneuver happens. */
  location: LatLng;
};

export type DrivingRoute = {
  /** Road polyline as [lat, lng] points, ready for Leaflet. */
  coords: LatLng[];
  distanceKm: number;
  durationMin: number;
  /** Turn-by-turn maneuvers (only when requested). */
  steps?: RouteStep[];
};

export async function fetchDrivingRoute(
  from: LatLng,
  to: LatLng,
  withSteps = false,
): Promise<DrivingRoute | null> {
  // 1) Google Directions (via our server proxy). Already returns [lat, lng].
  try {
    const gp = new URLSearchParams({ from: `${from[0]},${from[1]}`, to: `${to[0]},${to[1]}` });
    if (withSteps) gp.set("steps", "1");
    const gres = await fetch(`/api/directions?${gp.toString()}`);
    if (gres.ok) {
      const gj = (await gres.json()) as DrivingRoute & { coords?: LatLng[] };
      if (Array.isArray(gj.coords) && gj.coords.length > 0) {
        return {
          coords: gj.coords,
          distanceKm: gj.distanceKm,
          durationMin: gj.durationMin,
          steps: gj.steps,
        };
      }
    }
  } catch {
    /* fall through to OSRM */
  }

  // 2) Fallback: public OSRM demo server (free, no key).
  try {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson${withSteps ? "&steps=true" : ""}`,
    );
    if (!res.ok) return null;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates) return null;
    return {
      // GeoJSON is [lng, lat]; Leaflet wants [lat, lng].
      coords: route.geometry.coordinates.map(([lng, lat]: [number, number]) => [lat, lng] as LatLng),
      distanceKm: route.distance / 1000,
      durationMin: route.duration / 60,
      steps: withSteps
        ? (route.legs?.[0]?.steps ?? []).map((s: any) => ({
            instruction: stepInstruction(s),
            location: [s.maneuver.location[1], s.maneuver.location[0]] as LatLng,
          }))
        : undefined,
    };
  } catch {
    return null;
  }
}

/** Compose a readable instruction from an OSRM step. */
function stepInstruction(step: any): string {
  const type = step?.maneuver?.type ?? "";
  const modifier = step?.maneuver?.modifier ?? "";
  const name = step?.name ? ` onto ${step.name}` : "";
  switch (type) {
    case "depart":
      return step?.name ? `Head out on ${step.name}` : "Head out";
    case "arrive":
      return "Arrive at your destination";
    case "roundabout":
    case "rotary":
      return `At the roundabout, take exit ${step?.maneuver?.exit ?? ""}`.trim();
    case "merge":
      return `Merge${modifier ? ` ${modifier}` : ""}${name}`;
    case "on ramp":
      return `Take the ramp${name}`;
    case "off ramp":
      return `Take the exit${name}`;
    case "fork":
      return `Keep ${modifier || "ahead"} at the fork${name}`;
    case "continue":
    case "new name":
      return step?.name ? `Continue on ${step.name}` : "Continue straight";
    default:
      return `${modifier ? `Turn ${modifier}` : "Continue"}${name}`;
  }
}

/** Straight-line distance in meters between two points. */
export function haversineM(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
