import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Crosshair, History, Loader2, MapPin, Search, Home } from "@/components/icons";
import { toast } from "sonner";

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { geocodeAddress, searchPlaces, type ResolvedPlace } from "@/lib/geo";
import {
  geolocationFailureMessage,
  hasSeenLocationPrompt,
  markLocationPromptSeen,
  placeToLocation,
  requestCurrentLocation,
  useDeliveryLocation,
  type DeliveryLocation,
} from "@/hooks/useDeliveryLocation";
import { useCountry } from "@/hooks/useCountry";

const PANEL_WIDTH = 416;

type SavedAddress = {
  id: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  postcode: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
};

/**
 * The "Deliver to …" control.
 *
 * Renders the current delivery location as a chip; tapping it opens a sheet
 * with every way of setting one: current location, a saved address, a typed
 * place, or something used recently.
 *
 * On first visit — and only once — it opens itself in "explain" mode rather
 * than firing the native permission prompt cold. A denied geolocation
 * permission is effectively permanent, so it is worth one screen of context.
 */
export function DeliveryLocationControl({ compact }: { compact?: boolean }) {
  const { location, recents, setLocation } = useDeliveryLocation();
  const [open, setOpen] = useState(false);
  const [introMode, setIntroMode] = useState(false);
  const autoOpened = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Desktop drops the panel from the button itself; phones ignore this.
  const [anchor, setAnchor] = useState({ left: 0, top: 0 });

  const show = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const left = Math.min(rect.left, window.innerWidth - PANEL_WIDTH - 16);
      setAnchor({ left: Math.max(16, left), top: rect.bottom + 8 });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (autoOpened.current) return;
    if (location || hasSeenLocationPrompt()) return;
    // The phone header and the desktop top bar are both mounted; only the one
    // on screen may open, or two panels stack up.
    if (!buttonRef.current?.offsetParent) return;
    // Let the page paint first — an instant sheet reads as an error.
    const timer = setTimeout(() => {
      autoOpened.current = true;
      setIntroMode(true);
      show();
    }, 600);
    return () => clearTimeout(timer);
  }, [location]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      markLocationPromptSeen();
      setIntroMode(false);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={show}
        aria-label={location ? `Delivering to ${location.label}. Change location` : "Set your delivery location"}
        className={`group flex min-w-0 items-center gap-1.5 rounded-full text-left transition hover:bg-muted ${
          compact ? "px-2 py-1" : "px-2.5 py-1.5"
        }`}
      >
        <MapPin className="h-4 w-4 shrink-0 text-[var(--brand-clay)]" />
        <span className="min-w-0">
          {!compact && (
            <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Deliver to
            </span>
          )}
          <span className="block max-w-[9rem] truncate text-sm font-bold text-foreground sm:max-w-[14rem]">
            {location?.label ?? "Set location"}
          </span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-y-0.5" />
      </button>

      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent
          side="bottom"
          onOpenAutoFocus={(event) => event.preventDefault()}
          style={
            {
              "--anchor-left": `${anchor.left}px`,
              "--anchor-top": `${anchor.top}px`,
              "--panel-width": `${PANEL_WIDTH}px`,
            } as CSSProperties
          }
          className="max-h-[88vh] overflow-y-auto [scrollbar-width:thin] rounded-t-3xl p-0 lg:inset-x-auto lg:bottom-auto lg:left-[var(--anchor-left)] lg:top-[var(--anchor-top)] lg:max-h-[calc(100dvh-var(--anchor-top)-1rem)] lg:w-[var(--panel-width)] lg:origin-top-left lg:rounded-3xl lg:data-[state=closed]:fade-out-0 lg:data-[state=closed]:slide-out-to-bottom-0 lg:data-[state=closed]:zoom-out-95 lg:data-[state=open]:duration-200 lg:data-[state=open]:fade-in-0 lg:data-[state=open]:slide-in-from-bottom-0 lg:data-[state=open]:zoom-in-95"
        >
          <LocationSheetBody
            introMode={introMode}
            current={location}
            recents={recents}
            onPicked={(next) => {
              setLocation(next);
              markLocationPromptSeen();
              setOpen(false);
              setIntroMode(false);
            }}
            onDismissIntro={() => setIntroMode(false)}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}

function LocationSheetBody({
  introMode,
  current,
  recents,
  onPicked,
  onDismissIntro,
}: {
  introMode: boolean;
  current: DeliveryLocation | null;
  recents: DeliveryLocation[];
  onPicked: (location: DeliveryLocation) => void;
  onDismissIntro: () => void;
}) {
  const [country] = useCountry();
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ResolvedPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolvingAddressId, setResolvingAddressId] = useState<string | null>(null);

  const { data: addresses } = useQuery<SavedAddress[]>({
    queryKey: ["delivery-location-addresses"],
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return [];
      const { data, error } = await supabase
        .from("addresses")
        .select("id,label,line1,line2,city,postcode,country,latitude,longitude,is_default")
        .eq("user_id", user.id)
        .order("is_default", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as SavedAddress[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const countryCodes = country === "UK" ? "gb" : "ng";

  // Debounced place search — Nominatim asks for no more than one call a second.
  useEffect(() => {
    const term = query.trim();
    if (term.length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const found = await searchPlaces(term, countryCodes);
      setResults(found);
      setSearching(false);
    }, 450);
    return () => clearTimeout(timer);
  }, [query, countryCodes]);

  const useCurrentLocation = async () => {
    setLocating(true);
    const result = await requestCurrentLocation();
    setLocating(false);
    if (!result.ok) {
      toast.error(geolocationFailureMessage(result.reason));
      onDismissIntro();
      return;
    }
    onPicked(result.location);
  };

  /**
   * Saved addresses were captured as free text long before we stored
   * coordinates, so most have none. Geocode on the way through and use the
   * result — the address row itself is backfilled separately.
   */
  const useSavedAddress = async (address: SavedAddress) => {
    const label = address.label || [address.line1, address.city].filter(Boolean).join(", ");

    if (typeof address.latitude === "number" && typeof address.longitude === "number") {
      onPicked({
        label,
        lat: address.latitude,
        lng: address.longitude,
        city: address.city,
        state: null,
        country: address.country === "UK" ? "UK" : "NG",
        source: "address",
        resolvedAt: new Date().toISOString(),
        addressId: address.id,
      });
      return;
    }

    setResolvingAddressId(address.id);
    const full = [address.line1, address.line2, address.city, address.postcode]
      .filter(Boolean)
      .join(", ");
    const point = await geocodeAddress(full, address.country === "UK" ? "gb" : "ng");
    setResolvingAddressId(null);

    if (!point) {
      toast.error("We couldn't place that address on the map. Try searching for your area instead.");
      return;
    }

    // Backfill the row so the next lookup is instant. Best-effort only.
    void supabase
      .from("addresses")
      .update({ latitude: point[0], longitude: point[1] })
      .eq("id", address.id);

    onPicked({
      label,
      lat: point[0],
      lng: point[1],
      city: address.city,
      state: null,
      country: address.country === "UK" ? "UK" : "NG",
      source: "address",
      resolvedAt: new Date().toISOString(),
      addressId: address.id,
    });
  };

  const otherRecents = useMemo(
    () =>
      recents.filter(
        (r) =>
          !current || Math.abs(r.lat - current.lat) > 1e-4 || Math.abs(r.lng - current.lng) > 1e-4,
      ),
    [recents, current],
  );

  return (
    <div className="px-5 pb-8 pt-6">
      <SheetHeader className="pr-10 text-left">
        <SheetTitle className="font-display text-xl font-bold">
          {introMode ? "Show food that can actually reach you" : "Where are we delivering?"}
        </SheetTitle>
        <SheetDescription>
          {introMode
            ? "Share your location and we'll only show kitchens and stores that deliver to your area — with real distances and times."
            : "Pick a location and the whole app follows it."}
        </SheetDescription>
      </SheetHeader>

      <div className="mt-5 space-y-5">
        {/* Current location */}
        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={locating}
          className="flex w-full items-center gap-3 rounded-2xl bg-[var(--brand-clay)] px-4 py-3.5 text-left text-white transition hover:opacity-90 disabled:opacity-70"
        >
          {locating ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
          ) : (
            <Crosshair className="h-5 w-5 shrink-0" />
          )}
          <span className="min-w-0">
            <span className="block text-sm font-bold">
              {locating ? "Finding you…" : "Use my current location"}
            </span>
            <span className="block text-xs opacity-80">Most accurate. You can change it any time.</span>
          </span>
        </button>

        {/* Manual search */}
        <div>
          <label htmlFor="location-search" className="sr-only">
            Search for a city, area or postcode
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="location-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter a city, area or postcode"
              autoComplete="off"
              className="w-full rounded-2xl bg-card py-3 pl-11 pr-4 text-sm font-medium shadow-card outline-none transition focus:ring-2 focus:ring-[var(--brand-clay)]"
            />
            {searching && (
              <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            )}
          </div>

          {results.length > 0 && (
            <ul className="mt-2 space-y-1">
              {results.map((place) => (
                <li key={`${place.lat},${place.lng}`}>
                  <button
                    type="button"
                    onClick={() => onPicked(placeToLocation(place, "manual"))}
                    className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-muted"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{place.label}</span>
                      {place.state && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {place.state}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!searching && query.trim().length >= 3 && results.length === 0 && (
            <p className="mt-2 px-1 text-xs text-muted-foreground">
              No places matched "{query.trim()}".
            </p>
          )}
        </div>

        {/* Saved addresses */}
        {(addresses?.length ?? 0) > 0 && (
          <section>
            <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Saved addresses
            </h3>
            <ul className="space-y-1">
              {(addresses ?? []).map((address) => (
                <li key={address.id}>
                  <button
                    type="button"
                    onClick={() => useSavedAddress(address)}
                    disabled={resolvingAddressId === address.id}
                    className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-muted disabled:opacity-60"
                  >
                    {resolvingAddressId === address.id ? (
                      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                    ) : (
                      <Home className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">
                          {address.label || address.line1}
                        </span>
                        {address.is_default && (
                          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                            Default
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[address.line1, address.city, address.postcode].filter(Boolean).join(", ")}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Recents */}
        {otherRecents.length > 0 && (
          <section>
            <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Recent
            </h3>
            <ul className="space-y-1">
              {otherRecents.map((recent) => (
                <li key={`${recent.lat},${recent.lng}`}>
                  <button
                    type="button"
                    onClick={() => onPicked({ ...recent, source: "recent" })}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-muted"
                  >
                    <History className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate text-sm font-semibold">{recent.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="px-1 text-xs text-muted-foreground">
          Prefer to type it once?{" "}
          <Link to="/addresses" className="font-semibold text-[var(--brand-clay)] underline">
            Save a delivery address
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
