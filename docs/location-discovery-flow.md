# NaijaEats — Discovery & Location: current flow vs. the flow we should have built

_Written 14 Sep 2026. Describes the app as it exists in this repo today, then the
location-first flow that should replace it._

---

## Part 1 — The flow we are following right now (as-built)

### 1. Sign up / sign in

The customer lands on `/auth`, creates an account or logs in. A `profiles` row is
created with a `country` (`NG` or `UK`) and an optional `default_city` that nothing in
the customer UI ever asks them to fill in.

**No location is requested at any point.** The app does not know, and never asks, where
the customer actually is.

### 2. Home / Discover (`/discover`)

- `CustomerShell` renders `CustomerLocationHeader` at the top. Despite the name, it
  contains a logo, a notifications bell and a wallet button — **no location element at
  all**.
- A `useCountry()` hook reads `ui_country` from `localStorage`, defaulting to `NG`. If
  the user has never toggled it, it is seeded once from `profile.country`.
- Vendors are fetched with exactly two filters:

  ```
  vendors.status = 'approved' AND vendors.country = <NG|UK>
  ```

  ordered by `is_featured`, then `rating`. **Every approved vendor in the entire
  country is returned to every customer.** A customer in Port Harcourt sees the same
  home page as a customer in Lekki. A customer in Manchester sees London kitchens at
  the top of the list because they are featured.

- Client-side chips (`Top rated`, `Fast`, `Free delivery`) filter that same
  country-wide list. None of them relate to distance.
- The copy under the heading says "trusted local kitchens… **near you**". Nothing in
  the query behind it is near the customer.

### 3. Search

**This is where the reported bug lives.**

- Mobile (`/discover`) and desktop (`CustomerShell` top bar) both render a search box as
  a `<form>` with a single `<input>` and a magnifier icon.
- The magnifier icon is styled `pointer-events-none` and there is **no submit button in
  the form**. Tapping the magnifier does nothing. The only way to trigger a search is
  to press Enter / the keyboard's "Go" key.
- That is the "search button is not working" report: to the user there is a search
  button, it just is not a button.

When the user does press Enter, they land on `/search?q=…`:

- Results are keyword-only. Vendors are matched with an `ilike` across
  `name, tagline, city, state, address_line`; dishes are matched on
  `name, description, tags, food type, category, vendor name, vendor city`.
- The only geographic constraint is, again, `country = NG|UK`.
- **Location is only ever matched if the user types a place name into the keyword box.**
  Typing "Lagos" works by accident — it is a substring match against the `city` column,
  not a location filter. Typing "jollof" returns jollof from anywhere in the country,
  sorted by rating, with no idea whether any of those kitchens deliver to the customer.
- There is no location input, no "use my location", no radius, no distance, no sort by
  proximity, and no empty state that says "nobody serves your area yet".

### 4. Browsing and ordering

- The customer scrolls a country-wide list and has to read the small city label on each
  `VendorCard` to guess whether the vendor is anywhere near them.
- They open a vendor, add items, and go to cart. Nothing at this point has validated
  that the vendor can reach them.
- Delivery fee is a **flat per-vendor number** (`vendors.delivery_fee`) and prep time is
  a flat `prep_time_minutes`. Neither is a function of how far away the customer is.

### 5. Address entry (`/addresses`)

- The customer types `line1`, `line2`, `city`, `postcode` as **free text**. No
  autocomplete, no validation, no map pin.
- The `addresses` table has `latitude` and `longitude` columns. **The form never
  populates them** — every saved address has `NULL` coordinates.
- So even the one place where the customer volunteers their location is stored as an
  unverified string.

### 6. Checkout and delivery

- The order is placed against a vendor that may be 700 km away; nothing blocks it.
- The rider side is the only part of the app with real geolocation:
  `useRiderLocation` / `RiderDeliveryMap` call `navigator.geolocation.watchPosition`,
  and `src/lib/geo.ts` can geocode and route via Google (proxied) with OSM fallback.
  **That capability exists and is used by nobody on the customer side.**

### 7. Xora (AI assistant)

- Xora now reads the customer's default saved address city (or `profiles.default_city`)
  and can answer "chefs near me" — but it matches on **city strings only**, because
  that is all the data there is. It cannot rank by distance, and if the saved city is
  "Lekki" while vendors are tagged "Lagos", it finds nothing and has to widen back out.

### What this flow costs us

| Symptom | Root cause |
| --- | --- |
| Search "button" does nothing | Decorative icon, no submit control |
| Irrelevant results | No geo filter — country is the only scope |
| "Near you" copy is untrue | No location is ever captured |
| Cannot compute real ETA or delivery fee | No coordinates on either side of the trip |
| Vendors in new cities look dead | Country-wide list buries them under featured/rating |
| Xora's location answers are brittle | String-matched cities, no radius |

---

## Part 2 — The flow we should have followed

The principle: **location is resolved before the catalogue is ever queried, and every
catalogue query is scoped by it.** Location is a first-class piece of app state, like
the auth session — not a keyword the user happens to type.

### 0. Data foundations (prerequisite, not user-facing)

Nothing below works until these exist:

- `vendors.latitude`, `vendors.longitude` — geocoded automatically (via the existing
  `/api/geocode` proxy) whenever a vendor saves their address, in vendor onboarding and
  in admin store editing. Backfill the existing rows.
- `vendors.delivery_radius_km` — how far this vendor will actually deliver (default by
  vendor type; editable by the vendor, overridable by admin).
- `addresses.latitude/longitude` — populated for real, from an autocomplete selection or
  a draggable map pin.
- A Postgres function `vendors_near(lat, lng, radius_km, country, type)` using
  `earthdistance`/PostGIS, returning vendors **with a `distance_km` column**, plus a
  spatial index. Distance filtering and sorting belong in the database, not in a
  `useMemo` over every vendor in Nigeria.
- `service_areas` (optional, phase 2) for cities we have not launched in yet, so we can
  tell the truth and capture demand instead of showing an empty grid.

### 1. First run — resolve location once, explicitly

On first authenticated load the app runs a **location resolution ladder** and stops at
the first step that succeeds:

1. **Saved default address** with coordinates → use it silently.
2. **Browser geolocation** — but only behind a *pre-permission* screen: a short sheet
   that says "Show kitchens that deliver to you" with `Use my current location` and
   `Enter my address instead`. We never fire the native prompt cold; a denied
   permission is expensive and permanent.
3. **Reverse-geocode** the coordinates to a human label ("Lekki Phase 1, Lagos") so the
   user can confirm what we think we know.
4. **Manual place search** — a location autocomplete (city / area / postcode) for anyone
   who declines, is on desktop, or is ordering for somewhere else.
5. **Fallback**: the country toggle and a city picker, exactly as today. The current
   behaviour becomes the last resort instead of the only option.

The result is stored as a single `DeliveryLocation` (`label`, `lat`, `lng`, `city`,
`country`, `source`) in a shared store, persisted, and broadcast — the same pattern
`useCountry` already uses. Country is **derived** from location rather than toggled
independently.

### 2. Location is always visible and always editable

`CustomerLocationHeader` finally earns its name: a pin icon plus
**"Deliver to: Lekki Phase 1 ▾"**. Tapping it opens a sheet with

- `Use my current location`
- the customer's saved addresses
- a location search field
- recently used locations

Changing it re-queries everything on the page. This single control replaces the NG/UK
toggle for most users — the market follows the address.

### 3. Discover becomes local

- Vendors are fetched via `vendors_near(...)` with the resolved coordinates and a
  default radius (e.g. 10 km urban / 25 km otherwise), returning `distance_km`.
- Cards show **"2.4 km · 25–35 min"** instead of a bare city name.
- Sort options become meaningful: `Nearest`, `Top rated nearby`, `Fastest`, `Free
  delivery`. Featured placement is only applied *within* the local result set, so a
  Lagos flagship no longer outranks the kitchen on the customer's street.
- Delivery fee and ETA are computed from real distance (the existing
  `fetchDrivingRoute` / `haversineM` helpers in `src/lib/geo.ts` already do this for
  riders).
- **Honest empty state**: "We're not live in Owerri yet — join the waitlist" with a
  `Browse anyway` escape hatch, rather than an empty grid or a country-wide dump.

### 4. Search becomes a real, location-aware search

Two changes, one mechanical and one conceptual.

**Mechanical — make the button a button.** The magnifier becomes a real
`<button type="submit">` with a hit target, an `aria-label` and a visible pressed state.
Enter still works; so does tapping. On `/search`, keep the live-as-you-type results but
also give the form an explicit submit so the interaction is never a dead end. Add a
clear (×) control and keep `?q=` in the URL so searches are shareable and
back-button-safe.

**Conceptual — search has two axes: *what* and *where*.**

```
┌──────────────────────────┬──────────────────────┐
│ 🔍  jollof rice          │ 📍  Lekki Phase 1 ▾  │
└──────────────────────────┴──────────────────────┘
```

- The *where* field is a **location autocomplete**, not a text column match. Picking a
  suggestion sets coordinates, not a string.
- It defaults to the resolved delivery location, so the common case needs no typing.
- Results are ranked by relevance **and** distance, and every result states how far it
  is. Anything outside the radius is either excluded or shown in a clearly separated
  "Further away" section — never silently mixed in.
- Typing a place name into the *what* box is detected and offered as a location chip
  ("Search **Ikeja** as a location instead?") rather than being matched as a keyword by
  coincidence.
- "Near me" is a one-tap chip, not a sentence the user has to compose.

### 5. Address entry that produces coordinates

At `/addresses` and at checkout, the address form uses place autocomplete. Selecting a
suggestion fills the fields *and* stores `latitude`/`longitude`. A small map with a
draggable pin lets the customer correct it — essential in areas where street addressing
is unreliable. Free text remains possible, but is geocoded on save and flagged for the
rider if it cannot be resolved.

### 6. Checkout that cannot fail on geography

Before payment, the app checks the delivery point against each vendor's
`delivery_radius_km`. Out of range means a clear message and alternatives —
"Switch to pickup", "Find similar nearby", "Change address" — **before** money moves,
not after a rider rejects the job.

### 7. Xora inherits the same context

Xora receives the resolved `DeliveryLocation` (coordinates, not just a city string) and
answers "chefs near me" from the same `vendors_near` function the UI uses, with real
distances. One source of truth means the assistant and the catalogue can never
disagree.

---

## Suggested sequencing

| Phase | Scope | Status |
| --- | --- | --- |
| **0** | Fix the search button (submit control + hit target) | **Built** |
| **1** | `vendors.latitude/longitude` + geocode-on-save + backfill | **Built** — migration needs applying |
| **2** | `DeliveryLocation` store, permission sheet, header control | **Built** |
| **3** | `vendors_near()` RPC + distance on cards + nearest sort | **Built** |
| **4** | Location field in search, "near me" chip, distance in results | **Built** |
| **5** | Addresses geocoded on save, radius check at checkout | **Built** — map pin still to do |
| **6** | Point Xora at `vendors_near()` | **Built** |

### What shipped in phases 0–3

- `supabase/migrations/20260914120000_vendor_geolocation.sql` — coordinates,
  `delivery_radius_km`, a GiST index and the `vendors_near()` function.
- `scripts/backfill-vendor-coordinates.mjs` — one-off geocode of existing vendors.
- `src/hooks/useDeliveryLocation.ts` — the resolution ladder and persisted state.
- `src/components/naija/DeliveryLocationControl.tsx` — the "Deliver to …" control
  and its pre-permission sheet.
- `src/hooks/useNearbyVendors.ts` — `vendors_near()` with a client-side haversine
  fallback for before the migration is applied.
- `/api/geocode` gained reverse geocoding; `src/lib/geo.ts` gained
  `reverseGeocode`, `searchPlaces` and `geocodeVendorLocation`.

### What shipped in phases 4–6

- `/search` gained a *where* axis: a `Near <city>` / `Everywhere` toggle beside
  the delivery-location chip, distance on every store card, a clear (×) control,
  and an empty state that distinguishes "no matches" from "matches exist but
  none deliver to you" — with a one-tap way to widen.
- `useNearbyIndex()` shares one proximity lookup between search and anything
  else that needs it.
- `/addresses` geocodes on save, so new addresses carry coordinates.
- The cart checks each vendor's delivery radius against the delivery point and
  blocks checkout before payment, with the shortfall shown in the summary panel.
- Xora receives the live delivery location and ranks vendors with the same
  `vendors_near()` function the UI uses, quoting real distances. Without
  coordinates it falls back to city matching and is told not to imply distance.

### Still outstanding

- Map pin / place autocomplete on the address form (free text is geocoded on
  save, but the customer can't drag a pin to correct it).
- `/chefs`, `/restaurants` and `/groceries` remain country-wide.
- Delivery fee and ETA are still flat per vendor rather than distance-based,
  even though the distance is now available.
