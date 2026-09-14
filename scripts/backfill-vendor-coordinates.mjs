#!/usr/bin/env node
/**
 * Backfill latitude/longitude for vendors that were created before addresses
 * were geocoded on save.
 *
 * Run once after applying the vendor geolocation migration:
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/backfill-vendor-coordinates.mjs
 *
 * Optional:
 *   GOOGLE_MAPS_API_KEY=...   use Google instead of OpenStreetMap
 *   DRY_RUN=1                 print what would change, write nothing
 *
 * Nominatim asks for at most one request per second, so this is deliberately
 * unhurried. A few hundred vendors takes a few minutes.
 */

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GOOGLE_KEY = process.env.GOOGLE_MAPS_API_KEY;
const DRY_RUN = process.env.DRY_RUN === "1";

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildQuery(vendor) {
  return [vendor.address_line, vendor.city, vendor.state]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(", ");
}

async function geocodeGoogle(query, country) {
  const params = new URLSearchParams({ address: query, key: GOOGLE_KEY });
  if (country) params.set("components", `country:${country}`);
  const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params}`);
  if (!res.ok) return null;
  const data = await res.json();
  const loc = data.results?.[0]?.geometry?.location;
  return loc ? { lat: loc.lat, lng: loc.lng } : null;
}

async function geocodeNominatim(query, countryCodes) {
  const params = new URLSearchParams({ format: "json", limit: "1", q: query });
  if (countryCodes) params.set("countrycodes", countryCodes);
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: {
      Accept: "application/json",
      // Nominatim's usage policy requires an identifying User-Agent.
      "User-Agent": "NaijaEats vendor backfill (admin script)",
    },
  });
  if (!res.ok) return null;
  const results = await res.json();
  if (!results?.[0]) return null;
  return { lat: Number(results[0].lat), lng: Number(results[0].lon) };
}

async function geocode(vendor) {
  const query = buildQuery(vendor);
  if (!query) return null;
  const iso = vendor.country === "UK" ? "GB" : "NG";
  if (GOOGLE_KEY) {
    const hit = await geocodeGoogle(query, iso);
    if (hit) return hit;
  }
  return geocodeNominatim(query, iso.toLowerCase());
}

async function main() {
  const { data: vendors, error } = await supabase
    .from("vendors")
    .select("id,name,address_line,city,state,country,latitude,longitude")
    .is("latitude", null);

  if (error) {
    console.error("Could not load vendors:", error.message);
    process.exit(1);
  }

  console.log(`${vendors.length} vendor(s) without coordinates.${DRY_RUN ? " (dry run)" : ""}\n`);

  let placed = 0;
  let skipped = 0;

  for (const vendor of vendors) {
    const query = buildQuery(vendor);
    if (!query) {
      console.warn(`· ${vendor.name}: no address to geocode — skipped`);
      skipped += 1;
      continue;
    }

    const point = await geocode(vendor);
    if (!point) {
      console.warn(`· ${vendor.name}: could not place "${query}"`);
      skipped += 1;
    } else {
      console.log(`✓ ${vendor.name}: ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`);
      if (!DRY_RUN) {
        const { error: updateError } = await supabase
          .from("vendors")
          .update({
            latitude: point.lat,
            longitude: point.lng,
            geocoded_at: new Date().toISOString(),
          })
          .eq("id", vendor.id);
        if (updateError) {
          console.error(`  ! failed to save: ${updateError.message}`);
          skipped += 1;
          continue;
        }
      }
      placed += 1;
    }

    // Respect Nominatim's rate limit when we're relying on it.
    if (!GOOGLE_KEY) await sleep(1100);
  }

  console.log(`\nDone. ${placed} placed, ${skipped} skipped.`);
  if (skipped > 0) {
    console.log("Skipped vendors need a street address before they can appear in 'near me' results.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
