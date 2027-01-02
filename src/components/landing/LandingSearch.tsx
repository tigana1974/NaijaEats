import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search } from "@/components/icons";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

const SearchContext = createContext<(query?: string) => void>(() => {});

/** Opens the landing page search, optionally with something already typed. */
export const useLandingSearch = () => useContext(SearchContext);

export function LandingSearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useCallback((next = "") => {
    setQuery(next);
    setOpen(true);
  }, []);
  return (
    <SearchContext.Provider value={search}>
      {children}
      <SearchDialog open={open} onOpenChange={setOpen} initialQuery={query} />
    </SearchContext.Provider>
  );
}

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function SearchDialog({
  open,
  onOpenChange,
  initialQuery,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialQuery: string;
}) {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const debounced = useDebounced(q, 220);

  useEffect(() => {
    if (open) {
      setQ(initialQuery);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open, initialQuery]);

  const term = debounced.trim();
  const { data, isFetching } = useQuery({
    queryKey: ["landing-search", term],
    enabled: term.length >= 2,
    queryFn: async () => {
      const like = `%${term.replace(/[%_]/g, "")}%`;
      const [vendorsRes, itemsRes] = await Promise.all([
        supabase
          .from("vendors")
          .select("id,name,slug,city,country,type,tagline,cover_image_url")
          .eq("status", "approved")
          .or(`name.ilike.${like},tagline.ilike.${like},city.ilike.${like}`)
          .limit(8),
        supabase
          .from("menu_items")
          .select("id,name,price,currency,image_url,vendor_id,vendors!inner(name,slug,city,status)")
          .eq("is_available", true)
          .eq("vendors.status", "approved")
          .or(`name.ilike.${like},description.ilike.${like}`)
          .limit(10),
      ]);
      return {
        vendors: vendorsRes.data ?? [],
        items: (itemsRes.data ?? []) as any[],
      };
    },
    staleTime: 30_000,
  });

  const fmt = (n: number, c: string) => `${c === "GBP" ? "£" : "₦"}${Number(n).toLocaleString()}`;
  const empty =
    term.length >= 2 &&
    !isFetching &&
    (data?.vendors.length ?? 0) === 0 &&
    (data?.items.length ?? 0) === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="lp max-w-2xl gap-0 overflow-hidden rounded-[20px] border-0 p-0 max-sm:w-[calc(100%-2rem)]"
      >
        <DialogTitle className="sr-only">Search NaijaEats</DialogTitle>
        <div className="flex items-center gap-3 py-4 pl-5 pr-12">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search dishes, chefs or cities"
            className="min-w-0 flex-1 bg-transparent outline-none text-base placeholder:text-muted-foreground"
          />
          {isFetching && <span className="text-xs text-muted-foreground">Searching…</span>}
        </div>

        <div className="max-h-[60vh] overflow-y-auto" data-lenis-prevent>
          {term.length < 2 && (
            <div className="p-6 text-sm text-muted-foreground">
              Type at least 2 letters to search across dishes, chefs and restaurants in Nigeria and
              the UK.
            </div>
          )}

          {empty && (
            <div className="p-6 text-sm text-muted-foreground text-center">
              No matches for "<span className="text-foreground">{term}</span>". Try a different
              word.
            </div>
          )}

          {(data?.vendors?.length ?? 0) > 0 && (
            <div className="p-2">
              <div className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                Chefs & Restaurants
              </div>
              {data!.vendors.map((v: any) => (
                <Link
                  key={v.id}
                  to="/vendor/$slug"
                  params={{ slug: v.slug }}
                  onClick={() => onOpenChange(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition"
                >
                  <div className="h-11 w-11 rounded-lg overflow-hidden bg-muted shrink-0">
                    {v.cover_image_url ? (
                      <img src={v.cover_image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full bg-[var(--gradient-warm)]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm truncate">{v.name}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {v.type?.replace("_", " ")} · {v.city} · {v.country}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              ))}
            </div>
          )}

          {(data?.items?.length ?? 0) > 0 && (
            <div className="p-2 border-t border-border">
              <div className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                Dishes
              </div>
              {data!.items.map((it: any) => (
                <Link
                  key={it.id}
                  to="/vendor/$slug"
                  params={{ slug: it.vendors.slug }}
                  onClick={() => onOpenChange(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition"
                >
                  <div className="h-11 w-11 rounded-lg overflow-hidden bg-muted shrink-0">
                    {it.image_url ? (
                      <img src={it.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full bg-[var(--gradient-warm)]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm truncate">{it.name}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {it.vendors.name} · {it.vendors.city}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-primary shrink-0">
                    {fmt(it.price, it.currency)}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 bg-muted/50 px-5 py-3 text-xs">
          <span className="text-muted-foreground">
            Sign in to order, save favourites and track delivery.
          </span>
          <Link
            to="/auth"
            onClick={() => onOpenChange(false)}
            className="grid h-10 shrink-0 place-items-center rounded-full bg-primary px-5 text-primary-foreground font-semibold hover:opacity-95 transition"
          >
            Sign in
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
