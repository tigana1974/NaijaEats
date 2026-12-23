import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Search, X } from "@/components/icons";
import { supabase } from "@/integrations/supabase/client";
import { useMyProfile } from "@/hooks/useMyProfile";
import { RoleShell } from "@/components/naija/RoleShell";
import { UberVendorCard } from "@/routes/_authenticated/discover";
import { useCountry, hasStoredCountry } from "@/hooks/useCountry";

// Fills two rows of three on desktop.
const TOP_COUNT = 6;

type VendorType = "restaurant" | "chef" | "grocery";

const TABS = [
  { type: "restaurant", to: "/restaurants", label: "Restaurants" },
  { type: "chef", to: "/chefs", label: "Chefs" },
  { type: "grocery", to: "/groceries", label: "Groceries" },
] as const;

/** Every shop of one kind. Backs the Restaurants, Chefs and Groceries pages. */
export function VendorBrowse({
  type,
  title,
  topTitle,
  moreTitle,
  noun,
}: {
  type: VendorType;
  title: string;
  topTitle: string;
  moreTitle: string;
  noun: string;
}) {
  const { data: profile } = useMyProfile();

  const [country, setCountry] = useCountry();

  // When profile loads, if user hasn't explicitly set a country, use their profile country
  useEffect(() => {
    if (profile?.country && !hasStoredCountry()) {
      setCountry(profile.country as "NG" | "UK");
    }
  }, [profile?.country]);

  const { data: vendors, isLoading: vendorsLoading } = useQuery({
    queryKey: ["browse-vendors", type, country],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendors")
        .select("*")
        .eq("status", "approved")
        .eq("country", country)
        .eq("type", type)
        .order("is_featured", { ascending: false })
        .order("rating", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();

  const filtered = (vendors ?? []).filter(
    (v: any) =>
      !q ||
      [v.name, v.city, v.tagline].filter(Boolean).some((s: string) => s.toLowerCase().includes(q)),
  );
  // While searching, skip the slider and show every match in the grid.
  const topStores = q ? [] : filtered.slice(0, TOP_COUNT);
  const otherStores = q ? filtered : filtered.slice(TOP_COUNT);

  const symbol = (c: string) => (c === "GBP" ? "£" : "₦");

  return (
    <RoleShell
      topBar={
        <div className="flex items-center justify-between gap-4 py-1">
          <div className="flex items-center gap-3 shrink-0">
            <div className="min-w-0">
              <div className="text-xl font-bold truncate text-zinc-900">{title}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`Search ${title}`}
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearch("");
              }}
              className={`grid h-11 w-11 place-items-center rounded-full transition ${
                searchOpen
                  ? "bg-[var(--brand-clay)] text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
            </button>
            <CountryToggle value={country} onChange={setCountry} />
          </div>
        </div>
      }
      containerClassName="mx-auto w-full max-w-2xl px-3 pb-28 sm:px-5 lg:max-w-7xl lg:px-8 lg:pb-16"
    >
      <div className="w-full pt-3 lg:pt-6">
        <div className="space-y-8">
          <div className="hidden items-center justify-between gap-6 lg:flex">
            <nav aria-label="Browse" className="inline-flex rounded-full bg-muted p-1">
              {TABS.map((tab) => (
                <Link
                  key={tab.type}
                  to={tab.to}
                  aria-current={tab.type === type ? "page" : undefined}
                  className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                    tab.type === type
                      ? "bg-card text-foreground shadow-card"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </Link>
              ))}
            </nav>
            <label className="relative w-72">
              <span className="sr-only">Filter {noun}</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter ${noun}`}
                className="w-full rounded-full bg-card py-2.5 pl-11 pr-4 text-sm font-medium shadow-card outline-none transition focus:ring-2 focus:ring-[var(--brand-clay)]"
              />
            </label>
          </div>
          <h1 className="hidden font-display text-4xl font-semibold tracking-tight lg:block">
            {title}
          </h1>

          {searchOpen && (
            <div className="relative lg:hidden">
              <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--brand-clay)]" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${noun}…`}
                className="w-full rounded-full bg-white ring-1 ring-zinc-200 pl-10 pr-10 py-3 text-sm font-medium placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] transition shadow-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 transition"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {(!q || topStores.length > 0) && (
            <section>
              <SectionHeader title={topTitle} />
              {vendorsLoading ? (
                <div className="mt-4 flex gap-4 overflow-hidden lg:grid lg:grid-cols-3 lg:gap-5">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="shrink-0 w-[280px] lg:w-auto aspect-[16/9] rounded-2xl bg-zinc-100 animate-pulse"
                    />
                  ))}
                </div>
              ) : topStores.length === 0 ? (
                <EmptyState
                  title={`No ${noun} yet`}
                  hint={`Check back soon as we expand in ${country === "NG" ? "Nigeria" : "the UK"}.`}
                />
              ) : (
                <div className="-mx-4 sm:mx-0 px-4 sm:px-0 mt-4 flex gap-4 overflow-x-auto pb-6 snap-x scroll-px-4 sm:scroll-px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-3 lg:gap-x-5 lg:gap-y-8 lg:overflow-visible lg:pb-0">
                  {topStores.map((v: any) => (
                    <div
                      key={v.id}
                      className="snap-start shrink-0 w-[280px] sm:w-[320px] lg:w-auto"
                    >
                      <UberVendorCard v={v} symbol={symbol} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {q && otherStores.length === 0 && (
            <EmptyState title="No matches found" hint="Try a different name or clear the search." />
          )}

          {otherStores.length > 0 && (
            <section className="mt-8">
              <SectionHeader title={q ? "Search results" : moreTitle} />
              <div className="mt-4 grid gap-x-4 gap-y-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-5 lg:gap-y-8">
                {otherStores.map((v: any) => (
                  <UberVendorCard key={v.id} v={v} symbol={symbol} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </RoleShell>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-6 w-1 rounded-full bg-gradient-to-b from-[var(--brand-clay)] to-[#ff6b35]" />
      <h2 className="font-display text-xl font-bold text-zinc-900 tracking-tight">{title}</h2>
    </div>
  );
}

function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="mt-4 rounded-[1.75rem] bg-gradient-to-br from-zinc-50/80 to-white p-8 text-center">
      <p className="font-bold text-zinc-700">{title}</p>
      <p className="mt-1.5 text-sm text-zinc-500 leading-relaxed">{hint}</p>
    </div>
  );
}

function CountryToggle({
  value,
  onChange,
}: {
  value: "NG" | "UK";
  onChange: (v: "NG" | "UK") => void;
}) {
  return (
    <div className="relative inline-flex h-11 w-[100px] shrink-0 items-center rounded-full bg-zinc-100 p-1 shadow-inner">
      <div
        className={`absolute top-1 bottom-1 w-[44px] rounded-full bg-white shadow-[0_2px_8px_-2px_rgba(0,0,0,0.15)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${value === "UK" ? "translate-x-[48px]" : "translate-x-0"}`}
      />
      <button
        type="button"
        onClick={() => onChange("NG")}
        className={`relative z-10 flex flex-1 items-center justify-center rounded-full transition-opacity duration-300 ${value === "NG" ? "opacity-100" : "opacity-50 hover:opacity-80"}`}
        aria-label="Switch to Nigeria"
      >
        <img
          src="https://flagcdn.com/w40/ng.png"
          alt="NG"
          className="h-[18px] w-[26px] rounded-sm object-cover shadow-sm "
        />
      </button>
      <button
        type="button"
        onClick={() => onChange("UK")}
        className={`relative z-10 flex flex-1 items-center justify-center rounded-full transition-opacity duration-300 ${value === "UK" ? "opacity-100" : "opacity-50 hover:opacity-80"}`}
        aria-label="Switch to United Kingdom"
      >
        <img
          src="https://flagcdn.com/w40/gb.png"
          alt="UK"
          className="h-[18px] w-[26px] rounded-sm object-cover shadow-sm "
        />
      </button>
    </div>
  );
}
