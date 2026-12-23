import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect, useRef, useMemo } from "react";
import { Search as SearchIcon, ArrowLeft, Utensils, Store, X, MapPin } from "@/components/icons";
import { supabase } from "@/integrations/supabase/client";
import { useMyProfile } from "@/hooks/useMyProfile";
import { CustomerShell } from "@/components/naija/CustomerShell";
import { DeliveryLocationControl } from "@/components/naija/DeliveryLocationControl";
import { useCountry, hasStoredCountry } from "@/hooks/useCountry";
import { useNearbyIndex, formatDistance, DEFAULT_RADIUS_KM } from "@/hooks/useNearbyVendors";
import { FoodCard, VendorCard } from "@/components/naija/customer-ui";

export const Route = createFileRoute("/_authenticated/search")({
  component: SearchPage,
  // `q` lets any search box elsewhere in the app (desktop top bar, discover
  // hero) hand its typed text straight to this page.
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    typeof s.q === "string" && s.q ? { q: s.q } : {},
});

const POPULAR_SEARCHES = ["Jollof Rice", "Suya", "Plantain", "Shawarma", "Burger"];
const ITEM_SEARCH_SELECT =
  "id, name, description, tags, price, image_url, is_available, is_featured, food_type:global_food_types(name), category:menu_categories(name), vendor:vendors!inner(id, slug, name, city, state, type, currency, country, status)";

type SearchVendor = {
  id: string;
  slug: string;
  name: string;
  cover_image_url: string | null;
  city: string | null;
  rating: number | null;
  prep_time_minutes: number | null;
  delivery_fee: number | null;
  currency: string;
  is_featured: boolean | null;
};

type SearchItem = {
  id: string;
  name: string;
  description: string | null;
  tags: string[] | null;
  price: number;
  image_url: string | null;
  is_featured: boolean;
  food_type: { name: string | null } | null;
  category: { name: string | null } | null;
  vendor: {
    id: string;
    slug: string;
    name: string;
    city: string | null;
    type: string;
    currency: string;
    country: string;
    status: string;
  } | null;
};

type SearchItemWithVendor = SearchItem & { vendor: NonNullable<SearchItem["vendor"]> };

function normalizeSearchValue(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function makeIlikePattern(value: string) {
  return `%${value.trim().replace(/[%_,()]/g, "")}%`;
}

function itemMatchesSearch(item: SearchItem, searchTerm: string) {
  const words = normalizeSearchValue(searchTerm).split(" ").filter(Boolean);
  if (words.length === 0) return false;

  const searchableText = normalizeSearchValue(
    [
      item.name,
      item.description,
      item.food_type?.name,
      item.category?.name,
      item.vendor?.name,
      item.vendor?.city,
      (item.vendor as { state?: string | null } | undefined)?.state,
      ...(Array.isArray(item.tags) ? item.tags : []),
    ].join(" "),
  );

  return words.every((word) => searchableText.includes(word));
}

function hasApprovedVendor(item: SearchItem): item is SearchItemWithVendor {
  return item.vendor?.status === "approved";
}

/**
 * The *where* axis of search.
 *
 * Location is a first-class filter here, not something the customer has to
 * encode as a keyword. It shows the current delivery location (tappable, same
 * control as the header) and lets them widen to the whole market in one tap.
 */
function SearchScopeBar({
  scope,
  onScopeChange,
  areaLabel,
  hasLocation,
}: {
  scope: "nearby" | "everywhere";
  onScopeChange: (scope: "nearby" | "everywhere") => void;
  areaLabel: string | null;
  hasLocation: boolean;
}) {
  if (!hasLocation) {
    // Nothing to scope by yet — offer to set it rather than silently
    // searching the entire country.
    return (
      <div className="flex items-center gap-2 rounded-2xl bg-zinc-50 px-3 py-2 ring-1 ring-zinc-200">
        <MapPin className="h-4 w-4 shrink-0 text-[var(--brand-clay)]" />
        <span className="text-xs font-medium text-zinc-600">
          Searching everywhere in this market.
        </span>
        <div className="ml-auto">
          <DeliveryLocationControl compact />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="inline-flex shrink-0 rounded-full bg-zinc-100 p-1">
        <button
          type="button"
          onClick={() => onScopeChange("nearby")}
          aria-pressed={scope === "nearby"}
          className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
            scope === "nearby"
              ? "bg-[var(--brand-clay)] text-white shadow-sm"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          {areaLabel ? `Near ${areaLabel}` : "Near me"}
        </button>
        <button
          type="button"
          onClick={() => onScopeChange("everywhere")}
          aria-pressed={scope === "everywhere"}
          className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
            scope === "everywhere"
              ? "bg-[var(--brand-clay)] text-white shadow-sm"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          Everywhere
        </button>
      </div>
      <div className="min-w-0">
        <DeliveryLocationControl compact />
      </div>
    </div>
  );
}

function SearchPage() {
  const navigate = useNavigate();
  const { q } = Route.useSearch();
  const [search, setSearch] = useState(q ?? "");
  const [filter, setFilter] = useState<"All" | "restaurant" | "grocery" | "chef" | "shopping" | "pickup">("All");
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: profile } = useMyProfile();

  // The second axis of search: *where*. Defaults to the customer's delivery
  // location; "Everywhere" is always one tap away.
  const [scope, setScope] = useState<"nearby" | "everywhere">("nearby");
  const [country, setCountry] = useCountry();
  const { index: nearbyIndex, location } = useNearbyIndex({
    country,
    enabled: scope === "nearby",
  });
  const scopedToLocation = scope === "nearby" && Boolean(nearbyIndex);

  useEffect(() => {
    if (profile?.country && !hasStoredCountry()) {
      setCountry(profile.country as "NG" | "UK");
    }
  }, [profile?.country]);

  // Auto-focus the input on mount
  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 100);
  }, []);

  // If another search box navigates here with a new ?q while this page is
  // already mounted, adopt the new term.
  useEffect(() => {
    if (q !== undefined) setSearch(q);
  }, [q]);

  const { data: vendors, isLoading: vendorsLoading, error: vendorsError } = useQuery<SearchVendor[]>({
    queryKey: ["search-vendors", search, filter],
    queryFn: async () => {
      if (!search.trim()) return [];
      const like = makeIlikePattern(search);
      const matchCols = `name.ilike.${like},tagline.ilike.${like},cuisine.ilike.${like},city.ilike.${like},state.ilike.${like},address_line.ilike.${like},description.ilike.${like}`;

      // Columns that might not exist yet in a database missing a migration
      // (e.g. vendors.state). PostgREST rejects the WHOLE .or() with a 400 if
      // any referenced column is unknown, which silently turned every search
      // into "No results found". So we degrade instead of failing.
      const fullMatch = matchCols;
      const safeMatch = `name.ilike.${like},tagline.ilike.${like},city.ilike.${like},address_line.ilike.${like}`;

      const build = (scopeToCountry: boolean, cols: string) => {
        let q = supabase.from("vendors").select("*").eq("status", "approved").or(cols);
        if (scopeToCountry) q = q.eq("country", country);
        if (filter !== "All" && filter !== "pickup" && filter !== "shopping") {
          q = q.eq("type", filter);
        }
        return q.order("rating", { ascending: false }).limit(10);
      };

      const run = async (scopeToCountry: boolean) => {
        const res = await build(scopeToCountry, fullMatch);
        if (!res.error) return res.data ?? [];
        console.warn(
          "[search] vendor query failed with the full column set — retrying without optional columns:",
          res.error.message,
        );
        const fallback = await build(scopeToCountry, safeMatch);
        if (fallback.error) throw fallback.error;
        return fallback.data ?? [];
      };

      const inCountry = await run(true);
      if (inCountry.length > 0) return inCountry;

      // Nothing in the selected region. The landing page searches every market,
      // so a place like "Port Harcourt" resolved there but looked empty here.
      return await run(false);
    },
    enabled: search.trim().length > 1,
  });

  const { data: items, isLoading: itemsLoading, error: itemsError } = useQuery<SearchItemWithVendor[]>({
    queryKey: ["search-items", search, filter],
    queryFn: async () => {
      const term = search.trim();
      if (!term) return [];
      const like = makeIlikePattern(term);
      const [textMatches, candidateMatches] = await Promise.all([
        supabase
          .from("menu_items")
          .select(ITEM_SEARCH_SELECT)
          .eq("is_available", true)
          .or(`name.ilike.${like},description.ilike.${like}`)
          .limit(100),
        supabase
          .from("menu_items")
          .select(ITEM_SEARCH_SELECT)
          .eq("is_available", true)
          .order("is_featured", { ascending: false })
          .limit(200),
      ]);
      if (textMatches.error) throw textMatches.error;
      if (candidateMatches.error) throw candidateMatches.error;

      const mergedItems = new Map<string, SearchItem>();
      [...(textMatches.data ?? []), ...(candidateMatches.data ?? [])].forEach((it) => {
        mergedItems.set(it.id, it as SearchItem);
      });

      const approved = Array.from(mergedItems.values()).filter(hasApprovedVendor);
      const inRegion = approved.filter((it) => it.vendor.country === country);
      // Same fallback as vendors: if the selected region has no match, widen to
      // every market instead of reporting "No results found".
      const pool = inRegion.length > 0 ? inRegion : approved;

      const filtered = pool
        .filter((it) => {
          if (filter !== "All" && filter !== "pickup" && filter !== "shopping") {
            return it.vendor.type === filter;
          }
          return true;
        })
        .filter((it) => itemMatchesSearch(it, term));

      return filtered.slice(0, 20);
    },
    enabled: search.trim().length > 1,
  });

  // Apply the *where* axis to whatever the *what* axis matched.
  const scopedVendors = useMemo(() => {
    const list = vendors ?? [];
    if (!scopedToLocation || !nearbyIndex) {
      return list.map((v) => ({ ...v, distance_km: null as number | null }));
    }
    return list
      .filter((v) => nearbyIndex.has(v.id))
      .map((v) => ({ ...v, distance_km: nearbyIndex.get(v.id) ?? null }))
      .sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
  }, [vendors, nearbyIndex, scopedToLocation]);

  const scopedItems = useMemo(() => {
    const list = items ?? [];
    if (!scopedToLocation || !nearbyIndex) return list;
    return list.filter((it) => nearbyIndex.has(it.vendor.id));
  }, [items, nearbyIndex, scopedToLocation]);

  // How much the location filter is hiding — worth saying out loud rather than
  // letting the customer wonder where the results went.
  const hiddenByLocation =
    (vendors?.length ?? 0) - scopedVendors.length + ((items?.length ?? 0) - scopedItems.length);

  const hasResults = scopedVendors.length > 0 || scopedItems.length > 0;
  const isSearching = search.trim().length > 1;
  const areaLabel = location?.city || location?.label || null;

  return (
    <CustomerShell
      topBar={
        <div className="w-full py-1 space-y-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate({ to: "/discover" })}
              className="shrink-0 h-10 w-10 flex items-center justify-center rounded-full bg-zinc-100 hover:bg-zinc-200 transition"
            >
              <ArrowLeft className="h-5 w-5 text-zinc-700" />
            </button>
            <div className="flex-1 relative">
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--brand-clay)]" />
              <input
                ref={inputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                type="search"
                enterKeyHint="search"
                placeholder="Dishes, chefs, restaurants, groceries, city or state"
                className="w-full rounded-full bg-zinc-50 border-transparent ring-1 ring-zinc-200 pl-10 pr-10 py-2.5 text-sm font-medium placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] transition"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-zinc-400 transition hover:bg-zinc-200 hover:text-zinc-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* The *where* axis, sitting beside the *what* axis. */}
          <SearchScopeBar
            scope={scope}
            onScopeChange={setScope}
            areaLabel={areaLabel}
            hasLocation={Boolean(location)}
          />
          {/* Chips */}
          <div className="flex gap-2 overflow-x-auto scrollbar-hide [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-4 px-4 sm:mx-0 sm:px-0">
            {[
              { id: "All", label: "All" },
              { id: "restaurant", label: "Restaurants" },
              { id: "chef", label: "Chefs" },
              { id: "grocery", label: "Groceries" },
              { id: "shopping", label: "Shopping" },
              { id: "pickup", label: "Pickup" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id as any)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  filter === f.id
                    ? "bg-[var(--brand-clay)] text-white"
                    : "bg-zinc-50 text-[var(--brand-clay)] hover:bg-zinc-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <div className="pt-6 lg:max-w-3xl lg:mx-auto space-y-8">
        {/* Desktop search header — the mobile topBar (with its own input) is
            hidden on lg, so the page needs its own input + filter chips here */}
        <div className="hidden lg:block space-y-4">
          <h1 className="font-display text-2xl font-bold tracking-tight">Search</h1>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--brand-clay)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              type="search"
              enterKeyHint="search"
              placeholder="Dishes, chefs, restaurants, groceries, city or state"
              autoFocus
              className="w-full rounded-full bg-zinc-50 border-transparent ring-1 ring-zinc-200 pl-10 pr-10 py-3 text-sm font-medium placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-zinc-400 transition hover:bg-zinc-200 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <SearchScopeBar
            scope={scope}
            onScopeChange={setScope}
            areaLabel={areaLabel}
            hasLocation={Boolean(location)}
          />
          <div className="flex gap-2 flex-wrap">
            {[
              { id: "All", label: "All" },
              { id: "restaurant", label: "Restaurants" },
              { id: "chef", label: "Chefs" },
              { id: "grocery", label: "Groceries" },
              { id: "shopping", label: "Shopping" },
              { id: "pickup", label: "Pickup" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id as any)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  filter === f.id
                    ? "bg-[var(--brand-clay)] text-white"
                    : "bg-zinc-50 text-[var(--brand-clay)] hover:bg-zinc-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {!isSearching ? (
          <section>
            <h2 className="font-display text-lg font-bold text-zinc-900 mb-4">Popular Searches</h2>
            <div className="flex flex-wrap gap-2">
              {POPULAR_SEARCHES.map((term) => (
                <button
                  key={term}
                  onClick={() => setSearch(term)}
                  className="px-4 py-2 rounded-full bg-zinc-100 text-zinc-700 text-sm font-semibold hover:bg-zinc-200 transition"
                >
                  {term}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <>
            {/* Vendors Results */}
            {(vendorsLoading || scopedVendors.length > 0) && (
              <section>
                <div className="flex items-center gap-2 mb-4">
                  <Store className="h-5 w-5 text-zinc-400" />
                  <h2 className="font-display text-lg font-bold text-zinc-900">Stores</h2>
                  {scopedToLocation && areaLabel && (
                    <span className="text-xs font-semibold text-zinc-400">
                      delivering to {areaLabel}
                    </span>
                  )}
                </div>
                {vendorsLoading ? (
                  <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
                    {Array.from({ length: 2 }).map((_, i) => (
                      <div key={i} className="aspect-[5/3] rounded-3xl bg-zinc-100 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
                    {scopedVendors.map((v) => (
                      <VendorCard
                        key={v.id}
                        slug={v.slug}
                        name={v.name}
                        coverUrl={v.cover_image_url}
                        city={v.city}
                        distanceLabel={formatDistance(v.distance_km)}
                        rating={v.rating}
                        prepMinutes={v.prep_time_minutes}
                        deliveryLabel={`Delivery ${v.currency === "GBP" ? "£" : "₦"}${Number(v.delivery_fee || 0).toLocaleString()}`}
                        isFeatured={Boolean(v.is_featured)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Dishes Results */}
            {(itemsLoading || scopedItems.length > 0) && (
              <section>
                <div className="flex items-center gap-2 mb-4">
                  <Utensils className="h-5 w-5 text-zinc-400" />
                  <h2 className="font-display text-lg font-bold text-zinc-900">Dishes</h2>
                </div>
                {itemsLoading ? (
                  <div className="grid gap-4 grid-cols-2 sm:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="aspect-[4/5] rounded-3xl bg-zinc-100 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-4 grid-cols-2 sm:grid-cols-3">
                    {scopedItems.map((it) => (
                      <FoodCard
                        key={it.id}
                        vendorSlug={it.vendor.slug}
                        itemId={it.id}
                        name={it.name}
                        imageUrl={it.image_url}
                        priceLabel={`${it.vendor.currency === "GBP" ? "£" : "₦"}${Number(it.price).toLocaleString()}`}
                        vendorName={it.vendor.name}
                        badge={it.is_featured ? "Top" : undefined}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Results exist, they just can't reach the customer. Say so and
                offer the way out, instead of a flat "no results". */}
            {!vendorsLoading && !itemsLoading && !hasResults && hiddenByLocation > 0 && (
              <div className="mt-12 rounded-3xl border border-dashed border-zinc-200 bg-zinc-50/50 p-8 text-center">
                <MapPin className="h-8 w-8 text-zinc-300 mx-auto mb-3" />
                <p className="font-semibold text-zinc-700">
                  Nothing matching "{search}" delivers to {areaLabel ?? "your area"}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500">
                  {hiddenByLocation} {hiddenByLocation === 1 ? "match is" : "matches are"} further
                  than {DEFAULT_RADIUS_KM} km away, or outside their own delivery range.
                </p>
                <button
                  type="button"
                  onClick={() => setScope("everywhere")}
                  className="mt-4 rounded-full bg-[var(--brand-clay)] px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90"
                >
                  Search everywhere anyway
                </button>
              </div>
            )}

            {!vendorsLoading && !itemsLoading && !hasResults && hiddenByLocation === 0 && (
              <div className="mt-12 rounded-3xl border border-dashed border-zinc-200 bg-zinc-50/50 p-8 text-center">
                <SearchIcon className="h-8 w-8 text-zinc-300 mx-auto mb-3" />
                {vendorsError || itemsError ? (
                  <>
                    <p className="font-semibold text-red-700">Search is unavailable</p>
                    <p className="mt-1 text-sm text-zinc-500">
                      {((vendorsError ?? itemsError) as Error)?.message ||
                        "Something went wrong running the search."}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-zinc-700">No results found</p>
                    <p className="mt-1 text-sm text-zinc-500">
                      We couldn't find anything matching "{search}". Try searching for something else.
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Results shown, but some were held back by the location filter. */}
            {!vendorsLoading && !itemsLoading && hasResults && scopedToLocation && hiddenByLocation > 0 && (
              <p className="pt-2 text-center text-xs text-zinc-500">
                {hiddenByLocation} more {hiddenByLocation === 1 ? "match" : "matches"} outside your
                delivery range.{" "}
                <button
                  type="button"
                  onClick={() => setScope("everywhere")}
                  className="font-bold text-[var(--brand-clay)] underline"
                >
                  Show everything
                </button>
              </p>
            )}
          </>
        )}
      </div>
    </CustomerShell>
  );
}
