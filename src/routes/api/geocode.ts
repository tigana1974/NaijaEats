import { createFileRoute } from "@tanstack/react-router";

/**
 * Server-side geocoding proxy backed by the Google Geocoding API.
 *
 * Kept on the server so the Google key is never exposed to the browser and so
 * we sidestep the CORS limits of Google's web-service APIs. `src/lib/geo.ts`
 * falls back to OpenStreetMap Nominatim automatically when this returns non-OK
 * (e.g. the key isn't set).
 *
 * Two modes:
 *   forward — `/api/geocode?q=12 Allen Avenue, Ikeja&country=ng`
 *   reverse — `/api/geocode?lat=6.6&lng=3.35`
 *
 * Both return `{ lat, lng, label, city, state, country }` so the caller can
 * show the user what we think we found, not just a pair of numbers.
 */
type GeocodeComponent = { long_name: string; short_name: string; types: string[] };
type GeocodeResult = {
  formatted_address?: string;
  address_components?: GeocodeComponent[];
  geometry?: { location?: { lat: number; lng: number } };
};

export const Route = createFileRoute("/api/geocode")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const key = process.env.GOOGLE_MAPS_API_KEY;
        if (!key) return json({ error: "maps_not_configured" }, 503);

        const url = new URL(request.url);
        const q = url.searchParams.get("q")?.trim();
        const lat = Number(url.searchParams.get("lat"));
        const lng = Number(url.searchParams.get("lng"));
        const isReverse = Number.isFinite(lat) && Number.isFinite(lng);

        if (!q && !isReverse) return json({ error: "missing_query" }, 400);
        if (isReverse && (lat < -90 || lat > 90 || lng < -180 || lng > 180)) {
          return json({ error: "invalid_coordinates" }, 400);
        }

        const params = new URLSearchParams({ key });
        if (q) {
          params.set("address", q);
          const country = url.searchParams.get("country")?.trim();
          if (country) params.set("components", `country:${country.toUpperCase()}`);
        } else {
          params.set("latlng", `${lat},${lng}`);
        }

        try {
          const res = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?${params}`,
          );
          const data = (await res.json()) as { status?: string; results?: GeocodeResult[] };
          const result = data.results?.[0];
          const loc = result?.geometry?.location;
          if (!result || !loc) return json({ error: data.status ?? "not_found" }, 404);

          const components = result.address_components ?? [];
          return json({
            lat: loc.lat,
            lng: loc.lng,
            label: result.formatted_address ?? null,
            city:
              component(components, "locality")
              ?? component(components, "postal_town")
              ?? component(components, "administrative_area_level_2"),
            state: component(components, "administrative_area_level_1"),
            country: component(components, "country", true),
          });
        } catch {
          return json({ error: "geocode_failed" }, 502);
        }
      },
    },
  },
});

function component(components: GeocodeComponent[], type: string, short = false) {
  const match = components.find((c) => c.types?.includes(type));
  if (!match) return null;
  return (short ? match.short_name : match.long_name) || null;
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
