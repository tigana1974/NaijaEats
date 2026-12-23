import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, MapPin, X } from "@/components/icons";
import { useDrawerOpen } from "@/hooks/useDrawerOpen";
import { outOfRange } from "@/lib/delivery";
import { geocodeAddress } from "@/lib/geo";
import { money, quotePlan, type PlanQuote, type PlanState } from "@/lib/mealPlan";

const slotLabel = (slot: string) => {
  const [day, meal] = slot.split("::");
  const date = new Date(day).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return `${date}, ${meal}`;
};

/** Review a meal plan as the real orders it becomes, choose an address, then pay. */
export function PlanCheckoutSheet({
  plan,
  paying,
  onRemove,
  onPay,
  onClose,
}: {
  plan: PlanState;
  paying: boolean;
  onRemove: (slot: string, itemId: string) => void;
  onPay: (quote: PlanQuote, address: string) => void;
  onClose: () => void;
}) {
  useDrawerOpen();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  // Only looked up on the map once typing has finished.
  const [settledTyped, setSettledTyped] = useState("");

  const {
    data: quote,
    error,
    refetch,
  } = useQuery({
    queryKey: ["meal-plan-quote", plan],
    queryFn: () => quotePlan(plan),
    // Prices must be current every time the sheet opens.
    staleTime: 0,
    gcTime: 0,
  });

  const { data: addresses = [], isLoading: addressesLoading } = useQuery({
    queryKey: ["my-addresses-for-checkout"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("addresses")
        .select("*")
        .order("is_default", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const addressId = chosenId ?? addresses[0]?.id ?? "custom";
  const saved: any = addresses.find((a) => a.id === addressId);
  const address = saved
    ? [saved.line1, saved.line2, saved.city, saved.postcode].filter(Boolean).join(", ")
    : typed.trim();
  const lookup = saved ? address : settledTyped;

  const { data: point, isFetching: locating } = useQuery({
    queryKey: ["plan-delivery-point", addressId, lookup, quote?.currency],
    enabled: !!quote && lookup.length > 4,
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<[number, number] | null> => {
      if (typeof saved?.latitude === "number" && typeof saved?.longitude === "number") {
        return [saved.latitude, saved.longitude];
      }
      return geocodeAddress(lookup, quote?.currency === "GBP" ? "gb" : "ng");
    },
  });

  const orders = (quote?.orders ?? []).map((order) => {
    const far = outOfRange(order.vendor, point);
    return {
      ...order,
      issue:
        order.issue ??
        (far
          ? `Too far. They deliver within ${Math.round(far.radius)} km of their kitchen.`
          : null),
    };
  });
  const blocked =
    !quote ||
    orders.length === 0 ||
    quote.unavailable.length > 0 ||
    quote.mixedCurrencies ||
    orders.some((o) => o.issue);
  const canPay = !blocked && address.length > 4 && !locating && !paying;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Review your meal plan"
    >
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={paying ? undefined : onClose}
      />
      <div className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-card shadow-2xl animate-in slide-in-from-bottom-4 duration-200 sm:max-w-md sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-6">
          <div>
            <h2 className="font-display text-xl font-bold">Review your plan</h2>
            {quote && (
              <p className="mt-1 text-sm text-muted-foreground">
                {orders.length === 1
                  ? "1 order, delivered at mealtime"
                  : `${orders.length} separate orders, each delivered at mealtime`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={paying}
            aria-label="Close"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted transition-colors hover:bg-foreground/10 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-3">
          <section>
            <label
              htmlFor="plan-address"
              className="mb-2 flex items-center gap-1.5 text-[13px] font-bold"
            >
              <MapPin className="h-4 w-4 text-[var(--brand-clay)]" /> Deliver to
            </label>
            {addresses.length > 0 && (
              <select
                id="plan-address"
                value={addressId}
                disabled={paying}
                onChange={(e) => setChosenId(e.target.value)}
                className="h-12 w-full rounded-2xl bg-muted px-4 text-base outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35 sm:text-sm"
              >
                {addresses.map((a: any) => (
                  <option key={a.id} value={a.id}>
                    {[a.label, a.line1, a.city].filter(Boolean).join(", ")}
                  </option>
                ))}
                <option value="custom">Another address</option>
              </select>
            )}
            {!addressesLoading && !saved && (
              <input
                id={addresses.length > 0 ? undefined : "plan-address"}
                value={typed}
                disabled={paying}
                onChange={(e) => setTyped(e.target.value)}
                onBlur={() => setSettledTyped(typed.trim())}
                aria-label="Delivery address"
                placeholder="House number, street and city"
                className="mt-2 h-12 w-full rounded-2xl bg-muted px-4 text-base outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35 sm:text-sm"
              />
            )}
          </section>

          {error ? (
            <div className="rounded-2xl bg-muted/70 p-5 text-center text-sm">
              We couldn't load the latest prices.
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-2 block w-full font-bold text-[var(--brand-clay)]"
              >
                Try again
              </button>
            </div>
          ) : !quote ? (
            <div
              className="grid place-items-center py-10"
              role="status"
              aria-label="Loading prices"
            >
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              {quote.unavailable.map((dish) => (
                <div
                  key={`${dish.slot}:${dish.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-800"
                >
                  <span>
                    <span className="font-bold">{dish.name}</span> is no longer available (
                    {slotLabel(dish.slot)}).
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(dish.slot, dish.id)}
                    className="h-10 shrink-0 rounded-full bg-white px-4 text-[13px] font-bold"
                  >
                    Remove
                  </button>
                </div>
              ))}

              {orders.map((order) => (
                <section key={order.key} className="rounded-2xl bg-muted/60 p-4">
                  <div className="text-sm font-bold">{order.vendor.name}</div>
                  <div className="text-[13px] text-muted-foreground">
                    {slotLabel(order.slot)}
                    {order.scheduledFor
                      ? ` at ${new Date(order.scheduledFor).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`
                      : ", as soon as possible"}
                  </div>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex justify-between gap-3">
                        <span className="min-w-0">{item.name}</span>
                        <span className="shrink-0 tabular-nums">
                          {money(item.price, order.currency)}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-3 text-muted-foreground">
                      <span>Delivery</span>
                      <span className="tabular-nums">
                        {order.deliveryFee ? money(order.deliveryFee, order.currency) : "Free"}
                      </span>
                    </li>
                  </ul>
                  {order.issue && (
                    <p className="mt-3 text-[13px] font-semibold text-red-700 dark:text-red-300">
                      {order.issue}
                    </p>
                  )}
                </section>
              ))}

              {quote.mixedCurrencies && (
                <p className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">
                  This plan mixes naira and pound vendors. Keep to one currency per payment.
                </p>
              )}

              {orders.length > 0 && !quote.mixedCurrencies && (
                <dl className="space-y-1.5 px-1 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Food</dt>
                    <dd className="tabular-nums">{money(quote.subtotal, quote.currency)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Delivery</dt>
                    <dd className="tabular-nums">
                      {quote.delivery ? money(quote.delivery, quote.currency) : "Free"}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-1.5 font-display text-lg font-bold">
                    <dt>Total</dt>
                    <dd className="tabular-nums">{money(quote.total, quote.currency)}</dd>
                  </div>
                </dl>
              )}
            </>
          )}
        </div>

        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          <button
            type="button"
            onClick={() => quote && onPay(quote, address)}
            disabled={!canPay}
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[var(--brand-clay)] px-4 text-[15px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {paying
              ? "Placing your orders…"
              : blocked || !quote
                ? "Pay from wallet"
                : address.length > 4
                  ? `Pay ${money(quote.total, quote.currency)}`
                  : "Add an address to pay"}
          </button>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Paid from your wallet.{" "}
            <Link to="/wallet/top-up" className="font-semibold underline underline-offset-2">
              Top up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
