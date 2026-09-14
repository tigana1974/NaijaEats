import { useCallback, useEffect, useState } from "react";

import { reverseGeocode, type ResolvedPlace } from "@/lib/geo";
import type { Country } from "@/hooks/useCountry";

/**
 * Where the customer is ordering to.
 *
 * This is app-level state, like the auth session — resolved once, then used to
 * scope every catalogue query. It deliberately mirrors the `useCountry`
 * pattern (localStorage + a broadcast event) so every mounted consumer
 * re-renders together, including across tabs.
 *
 * Resolution ladder, first hit wins:
 *   1. a location the customer already chose (this store)
 *   2. their default saved address, if it has coordinates
 *   3. browser geolocation — only after they accept our own pre-permission
 *      sheet, never fired cold
 *   4. a place they type in
 *   5. the NG/UK country toggle, i.e. today's behaviour, as the last resort
 */

export type LocationSource = "gps" | "address" | "manual" | "recent";

export type DeliveryLocation = {
  label: string;
  lat: number;
  lng: number;
  city: string | null;
  state: string | null;
  country: Country | null;
  source: LocationSource;
  /** When this fix was taken — GPS fixes go stale, typed addresses don't. */
  resolvedAt: string;
  /** Set when the location came from a saved address row. */
  addressId?: string | null;
};

const KEY = "naijaeats.delivery.location.v1";
const RECENTS_KEY = "naijaeats.delivery.location.recents.v1";
const PROMPT_KEY = "naijaeats.delivery.location.prompted.v1";
const EVENT = "naijaeats:delivery-location-changed";
const MAX_RECENTS = 5;

/** A GPS fix older than this is re-taken rather than trusted. */
const GPS_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/* ─────────── storage ─────────── */

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked — the in-memory value still works this session */
  }
}

export function readStoredLocation(): DeliveryLocation | null {
  const stored = read<DeliveryLocation | null>(KEY, null);
  if (!stored || typeof stored.lat !== "number" || typeof stored.lng !== "number") return null;
  // Don't trust a stale GPS fix — the customer has probably moved.
  if (stored.source === "gps" && Date.now() - Date.parse(stored.resolvedAt) > GPS_MAX_AGE_MS) {
    return null;
  }
  return stored;
}

export function readRecentLocations(): DeliveryLocation[] {
  return read<DeliveryLocation[]>(RECENTS_KEY, []);
}

/** True once the customer has seen our pre-permission sheet, whatever they chose. */
export function hasSeenLocationPrompt(): boolean {
  return typeof window !== "undefined" && localStorage.getItem(PROMPT_KEY) !== null;
}

export function markLocationPromptSeen() {
  write(PROMPT_KEY, { at: new Date().toISOString() });
}

/* ─────────── hook ─────────── */

export function useDeliveryLocation() {
  const [location, setLocationState] = useState<DeliveryLocation | null>(() => readStoredLocation());
  const [recents, setRecents] = useState<DeliveryLocation[]>(() => readRecentLocations());

  useEffect(() => {
    const sync = () => {
      setLocationState(readStoredLocation());
      setRecents(readRecentLocations());
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync); // cross-tab
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setLocation = useCallback((next: DeliveryLocation | null) => {
    if (typeof window === "undefined") return;
    if (next) {
      write(KEY, next);
      // Keep a short history so switching between home and work is one tap.
      const deduped = [
        next,
        ...readRecentLocations().filter(
          (r) => !(Math.abs(r.lat - next.lat) < 1e-4 && Math.abs(r.lng - next.lng) < 1e-4),
        ),
      ].slice(0, MAX_RECENTS);
      write(RECENTS_KEY, deduped);
    } else {
      try {
        localStorage.removeItem(KEY);
      } catch {
        /* ignore */
      }
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { location, recents, setLocation };
}

/* ─────────── browser geolocation ─────────── */

export type GeolocationFailure =
  | "unsupported"
  | "denied"
  | "unavailable"
  | "timeout"
  | "unresolved";

/**
 * Ask the browser for a fix and turn it into a `DeliveryLocation`.
 *
 * Only call this from a user gesture that follows our own explanation sheet —
 * a denied permission is sticky, so it is not something to spend cheaply.
 */
export async function requestCurrentLocation(): Promise<
  { ok: true; location: DeliveryLocation } | { ok: false; reason: GeolocationFailure }
> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return { ok: false, reason: "unsupported" };
  }

  const position = await new Promise<GeolocationPosition | GeolocationPositionError>((resolve) => {
    navigator.geolocation.getCurrentPosition(resolve, resolve, {
      enableHighAccuracy: true,
      timeout: 12_000,
      maximumAge: 5 * 60 * 1000,
    });
  });

  if (!("coords" in position)) {
    if (position.code === position.PERMISSION_DENIED) return { ok: false, reason: "denied" };
    if (position.code === position.TIMEOUT) return { ok: false, reason: "timeout" };
    return { ok: false, reason: "unavailable" };
  }

  const { latitude, longitude } = position.coords;
  const place = await reverseGeocode(latitude, longitude);
  if (!place) {
    // We have coordinates but no name for them. Still usable for distance
    // search — just show it honestly rather than inventing a label.
    return {
      ok: true,
      location: {
        label: "Current location",
        lat: latitude,
        lng: longitude,
        city: null,
        state: null,
        country: null,
        source: "gps",
        resolvedAt: new Date().toISOString(),
      },
    };
  }

  return { ok: true, location: placeToLocation(place, "gps") };
}

export function placeToLocation(place: ResolvedPlace, source: LocationSource): DeliveryLocation {
  return {
    label: place.label,
    lat: place.lat,
    lng: place.lng,
    city: place.city,
    state: place.state,
    country: place.country === "NG" || place.country === "UK" ? place.country : null,
    source,
    resolvedAt: new Date().toISOString(),
  };
}

export function geolocationFailureMessage(reason: GeolocationFailure): string {
  switch (reason) {
    case "unsupported":
      return "This browser can't share your location. Enter your area instead.";
    case "denied":
      return "Location is blocked for this site. Turn it back on in your browser settings, or enter your area instead.";
    case "timeout":
      return "That took too long. Try again, or enter your area instead.";
    case "unresolved":
      return "We couldn't work out where that is. Try entering your area instead.";
    default:
      return "We couldn't get your location just now. Enter your area instead.";
  }
}
