import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Trash2,
  ShoppingCart,
  MapPin,
  StickyNote,
  Store,
  ShieldCheck,
  CreditCard,
  TicketPercent,
  Check,
  CalendarClock,
} from "@/components/icons";
import { supabase } from "@/integrations/supabase/client";
import { useCart, type Cart } from "@/hooks/useCart";
import { refreshWallet, walletPayOrder } from "@/lib/wallet";
import { geocodeAddress, haversineM } from "@/lib/geo";
import { RoleShell } from "@/components/naija/RoleShell";
import { QuantityStepper } from "@/components/naija/customer-ui";
import { toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import { PlateTumble } from "@/components/motion/PlateTumble";
import { CountUp } from "@/components/motion/CountUp";
import { celebrate } from "@/components/motion/celebrate";
import { WalletPinDialog } from "@/components/naija/WalletPinDialog";

export const Route = createFileRoute("/_authenticated/cart")({
  component: CartPage,
});

type CouponKind = "flat" | "percent" | "free_delivery";
type AppliedCoupon = {
  code: string;
  kind: CouponKind;
  value: number; // flat: currency units off, percent: 0-100, free_delivery: unused
  label: string;
};

const COUPONS: Record<string, Omit<AppliedCoupon, "code">> = {
  WELCOME500: { kind: "flat", value: 500, label: "₦500 off your first order" },
  NAIJA10: { kind: "percent", value: 10, label: "10% off subtotal" },
  FREEDEL: { kind: "free_delivery", value: 0, label: "Free delivery" },
};

function CartPage() {
  const navigate = useNavigate();
  const { carts, setQuantity, removeItem, clearVendorCart } = useCart();

  const [address, setAddress] = useState("");
  const [selectedAddressId, setSelectedAddressId] = useState<string>("custom");
  const [note, setNote] = useState("");
  const [placing, setPlacing] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduleTime, setScheduleTime] = useState("");

  const { data: addresses } = useQuery({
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

  // Fetch real vendor logos & cover images for the vendors in the cart so we
  // can show the shop's own branding instead of a generic Store icon.
  const vendorIds = Object.keys(carts);
  const { data: vendorMeta } = useQuery({
    queryKey: ["cart-vendor-meta", vendorIds.join(",")],
    enabled: vendorIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("vendors")
        .select(
          "id, logo_url, cover_image_url, offers_free_delivery, type, latitude, longitude, delivery_radius_km",
        )
        .in("id", vendorIds);
      const byId: Record<
        string,
        {
          logo_url: string | null;
          cover_image_url: string | null;
          offers_free_delivery: boolean;
          type?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          delivery_radius_km?: number | null;
        }
      > = {};
      for (const v of data ?? []) {
        byId[v.id] = {
          logo_url: v.logo_url,
          cover_image_url: v.cover_image_url,
          offers_free_delivery: v.offers_free_delivery,
          type: (v as any).type ?? null,
          latitude: (v as any).latitude ?? null,
          longitude: (v as any).longitude ?? null,
          delivery_radius_km: (v as any).delivery_radius_km ?? null,
        };
      }
      return byId;
    },
    staleTime: 5 * 60 * 1000,
  });

  const formatAddress = (a: any) =>
    [a.line1, a.line2, a.city, a.postcode].filter(Boolean).join(", ");

  const selectedAddress = (addresses ?? []).find((a: any) => a.id === selectedAddressId);

  const resolvedAddress =
    selectedAddressId === "custom" ? address.trim() : formatAddress(selectedAddress ?? {});

  const vendorCarts = Object.values(carts);

  /* ─── Can these vendors actually reach this address? ─── */

  // Where we're delivering, as coordinates: the saved address if it has them,
  // otherwise geocode whatever was typed. Cached per address string.
  const { data: deliveryPoint } = useQuery({
    queryKey: ["cart-delivery-point", resolvedAddress, selectedAddressId],
    enabled: resolvedAddress.length > 4,
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<[number, number] | null> => {
      if (
        selectedAddress
        && typeof selectedAddress.latitude === "number"
        && typeof selectedAddress.longitude === "number"
      ) {
        return [selectedAddress.latitude, selectedAddress.longitude];
      }
      const countryCode = selectedAddress?.country === "UK" ? "gb" : "ng";
      return geocodeAddress(resolvedAddress, countryCode);
    },
  });

  const defaultRadiusFor = (type: string | null | undefined) =>
    type === "grocery" ? 12 : type === "chef" ? 25 : 10;

  // Only vendors we can actually measure are judged. A vendor without
  // coordinates is left alone rather than blocked on a guess.
  const outOfRangeVendors = vendorCarts
    .map((cart) => {
      const meta = vendorMeta?.[cart.vendorId];
      if (!deliveryPoint || !meta) return null;
      if (typeof meta.latitude !== "number" || typeof meta.longitude !== "number") return null;
      const km = haversineM(deliveryPoint, [meta.latitude, meta.longitude]) / 1000;
      const radius = Number(meta.delivery_radius_km) || defaultRadiusFor(meta.type);
      return km > radius ? { cart, km, radius } : null;
    })
    .filter((entry): entry is { cart: (typeof vendorCarts)[number]; km: number; radius: number } =>
      Boolean(entry),
    );

  // Aggregate summary across every vendor in the cart
  const primaryCurrency = vendorCarts[0]?.currency ?? "NGN";
  const symbol = (c: string) => (c === "GBP" ? "£" : "₦");
  const fmtWith = (n: number, c: string) => `${symbol(c)}${Number(n).toLocaleString()}`;

  const grandSubtotal = vendorCarts.reduce(
    (s, c) => s + c.items.reduce((si, i) => si + i.price * i.quantity, 0),
    0,
  );

  const getStandardDeliveryFee = (currency: string) => (currency === "GBP" ? 3.5 : 1500);

  const grandDelivery = vendorCarts.reduce((s, c) => {
    const isFree = vendorMeta?.[c.vendorId]?.offers_free_delivery;
    if (isFree) return s;
    return s + getStandardDeliveryFee(c.currency);
  }, 0);

  // Coupon discount is derived from the applied coupon + current totals so it
  // stays live as the customer adds or removes items.
  const couponDiscount = (() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.kind === "flat") return Math.min(appliedCoupon.value, grandSubtotal);
    if (appliedCoupon.kind === "percent")
      return Math.round((grandSubtotal * appliedCoupon.value) / 100);
    if (appliedCoupon.kind === "free_delivery") return grandDelivery;
    return 0;
  })();

  const grandTotal = Math.max(0, grandSubtotal + grandDelivery - couponDiscount);

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError("Enter a code");
      return;
    }
    const match = COUPONS[code];
    if (!match) {
      setCouponError("That code isn't valid");
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon({ code, ...match });
    setCouponError(null);
    toast.success(`Coupon applied · ${match.label}`);
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  };

  // A vendor cart is "below minimum" if its own subtotal is under its minOrder.
  const failingVendors = vendorCarts.filter((c) => {
    const sub = c.items.reduce((s, i) => s + i.price * i.quantity, 0);
    return sub < c.minOrder;
  });
  const canCheckout =
    vendorCarts.length > 0
    && failingVendors.length === 0
    && outOfRangeVendors.length === 0
    && !!resolvedAddress
    && !placing;

  // Validate first, then ask for the wallet PIN. Nothing is created or charged
  // until the PIN is verified.
  const placeAllOrders = () => {
    if (!resolvedAddress) return toast.error("Please enter a delivery address");
    if (failingVendors.length > 0) {
      const v = failingVendors[0];
      return toast.error(
        `${v.vendorName} needs a minimum order of ${fmtWith(v.minOrder, v.currency)}`,
      );
    }
    // Catch this before money moves, not after a rider rejects the job.
    if (outOfRangeVendors.length > 0) {
      const { cart, radius } = outOfRangeVendors[0];
      return toast.error(
        `${cart.vendorName} only delivers within ${Math.round(radius)} km of their kitchen. Change your address or remove them from the cart.`,
      );
    }

    setPinOpen(true);
  };

  const payAndPlaceOrders = async () => {
    setPlacing(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        toast.error("Please sign in to place an order");
        navigate({ to: "/auth" });
        return;
      }

      const w = await refreshWallet();
      if (w.balance < grandTotal) {
        toast.error("Insufficient wallet balance. Please top up your wallet.");
        navigate({ to: "/wallet" });
        return;
      }

      // Create every order first — one row per vendor. Do them serially so a
      // partial failure doesn't leave orphan orders in flight.
      const orderIds: string[] = [];
      for (const cart of vendorCarts) {
        const { data: orderId, error } = await supabase.rpc("create_order", {
          p_vendor_id: cart.vendorId,
          p_items: cart.items.map((i) => ({ menu_item_id: i.menuItemId, quantity: i.quantity })),
          p_delivery_address: resolvedAddress,
          p_customer_note: note.trim() || undefined,
          p_scheduled_for:
            isScheduled && scheduleTime ? new Date(scheduleTime).toISOString() : undefined,
          p_calculated_delivery_fee: getStandardDeliveryFee(cart.currency),
        });
        if (error) throw error;
        if (!orderId) throw new Error(`Could not create order for ${cart.vendorName}`);
        orderIds.push(orderId as unknown as string);
      }

      // Clear the local cart now that everything is placed on the server.
      for (const c of vendorCarts) clearVendorCart(c.vendorId);

      // Pay each order from the server-side wallet — the RPC atomically
      // debits the balance and marks the order paid.
      for (const orderId of orderIds) {
        await walletPayOrder(orderId);
      }

      celebrate({
        title: orderIds.length > 1 ? `${orderIds.length} orders placed` : "Order placed",
        body: "Paid from your wallet. The kitchen has it now.",
      });
      navigate({ to: "/orders" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not place order");
      navigate({ to: "/orders" });
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
    <RoleShell
      topBar={<h1 className="font-display text-lg font-bold">Your cart</h1>}
      showBack
      backTo="/discover"
      containerClassName="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-16"
    >
      {vendorCarts.length === 0 ? (
        <div className="relative mx-auto mt-4 max-w-2xl overflow-hidden rounded-lg bg-muted/50 pt-12 text-center">
          <h2 className="font-display text-3xl font-semibold tracking-tight">Your cart is empty</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Browse vendors and add something delicious.
          </p>
          <Link
            to="/discover"
            className="mt-5 inline-block rounded-lg bg-[#171714] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black"
          >
            Browse vendors
          </Link>
          <PlateTumble className="mt-2 h-64 sm:h-72" />
        </div>
      ) : (
        <div className="grid gap-6 pb-44 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.65fr)] lg:items-start lg:pb-8">
          <header className="border-b border-border pb-5 lg:col-span-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.17em] text-[var(--brand-clay)]">
              Checkout
            </div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <h1 className="font-display text-3xl font-semibold tracking-normal sm:text-4xl">
                Your cart, ready when you are.
              </h1>
              <p className="text-sm text-muted-foreground">
                {vendorCarts.length} vendor{vendorCarts.length === 1 ? "" : "s"} ·{" "}
                {vendorCarts.reduce((count, cart) => count + cart.items.length, 0)} item types
              </p>
            </div>
          </header>
          <div className="space-y-4 lg:col-start-1 lg:row-start-2">
            {/* ─── Foods grouped by vendor ─── */}
            {vendorCarts.map((cart) => {
              const fmt = (n: number) => fmtWith(n, cart.currency);
              const subtotal = cart.items.reduce((s, i) => s + i.price * i.quantity, 0);
              const belowMinimum = subtotal < cart.minOrder;
              const meta = vendorMeta?.[cart.vendorId];
              const logoSrc = meta?.logo_url || meta?.cover_image_url || null;

              return (
                <section
                  key={cart.vendorId}
                  className="overflow-hidden rounded-lg bg-card ring-1 ring-border shadow-[0_16px_35px_-30px_rgba(0,0,0,0.5)]"
                >
                  {/* Vendor header — real logo + name */}
                  <div className="bg-muted/40 border-b border-border px-4 py-3 flex items-center justify-between gap-3">
                    <Link
                      to="/vendor/$slug"
                      params={{ slug: cart.vendorSlug }}
                      className="flex items-center gap-2.5 min-w-0 group"
                    >
                      <span className="h-10 w-10 shrink-0 rounded-full overflow-hidden ring-1 ring-border bg-muted grid place-items-center">
                        {logoSrc ? (
                          <img
                            src={logoSrc}
                            alt={cart.vendorName}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="grid h-full w-full place-items-center bg-[var(--brand-clay)]/10 text-[var(--brand-clay)]">
                            <Store className="h-4 w-4" />
                          </span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                          From
                        </div>
                        <div className="font-bold text-sm text-foreground truncate group-hover:underline">
                          {cart.vendorName}
                        </div>
                      </div>
                    </Link>
                    <button
                      onClick={() => clearVendorCart(cart.vendorId)}
                      className="text-xs font-semibold text-red-500 hover:text-red-700 shrink-0"
                    >
                      Clear
                    </button>
                  </div>

                  {/* Items */}
                  <div className="divide-y divide-border">
                    <AnimatePresence initial={false}>
                    {cart.items.map((item) => (
                      <motion.div
                        key={item.menuItemId}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                        className="overflow-hidden"
                      >
                      <div className="flex items-center gap-3 p-3.5 sm:p-4">
                        <Link
                          to="/vendor/$slug/item/$itemId"
                          params={{ slug: cart.vendorSlug, itemId: item.menuItemId }}
                          className="h-16 w-16 shrink-0 rounded-lg bg-muted overflow-hidden ring-1 ring-border block"
                          aria-label={`View ${item.name}`}
                        >
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </Link>
                        <div className="flex-1 min-w-0">
                          <Link
                            to="/vendor/$slug/item/$itemId"
                            params={{ slug: cart.vendorSlug, itemId: item.menuItemId }}
                            className="text-sm font-semibold line-clamp-1 hover:underline"
                          >
                            {item.name}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {fmt(item.price)} each
                          </div>
                          <div className="mt-1.5 sm:hidden">
                            <QuantityStepper
                              value={item.quantity}
                              onChange={(next) => setQuantity(cart.vendorId, item.menuItemId, next)}
                              min={1}
                              size="sm"
                            />
                          </div>
                        </div>
                        <div className="hidden sm:block">
                          <QuantityStepper
                            value={item.quantity}
                            onChange={(next) => setQuantity(cart.vendorId, item.menuItemId, next)}
                            min={1}
                            size="sm"
                          />
                        </div>
                        <div className="w-20 text-right text-sm font-bold tabular-nums">
                          {fmt(item.price * item.quantity)}
                        </div>
                        <button
                          onClick={() => removeItem(cart.vendorId, item.menuItemId)}
                          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      </motion.div>
                    ))}
                    </AnimatePresence>
                  </div>

                  {/* Vendor mini-summary — inline, no checkout button */}
                  <div className="bg-muted/20 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 border-t border-border">
                    <span className="text-muted-foreground">
                      Subtotal{" "}
                      <span className="font-semibold text-foreground">{fmt(subtotal)}</span>
                      <span className="mx-2 opacity-40">·</span>
                      Delivery{" "}
                      {vendorMeta?.[cart.vendorId]?.offers_free_delivery ? (
                        <span className="font-semibold text-foreground">
                          <span className="line-through text-muted-foreground mr-1.5">
                            {fmt(getStandardDeliveryFee(cart.currency))}
                          </span>
                          Free
                        </span>
                      ) : (
                        <span className="font-semibold text-foreground">
                          {fmt(getStandardDeliveryFee(cart.currency))}
                        </span>
                      )}
                    </span>
                    {belowMinimum && (
                      <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-1 text-[10px] font-bold uppercase tracking-wider">
                        Add {fmt(cart.minOrder - subtotal)} to hit minimum
                      </span>
                    )}
                  </div>
                </section>
              );
            })}

            {/* ─── Delivery Address (BELOW the foods) ─── */}
          </div>
          <aside className="space-y-4 lg:col-start-2 lg:row-start-2 lg:sticky lg:top-24">
            <section className="rounded-lg bg-card ring-1 ring-border p-4 sm:p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[var(--brand-clay)]" />
                <h2 className="font-semibold text-sm">Delivery address</h2>
              </div>
              {addresses && addresses.length > 0 && (
                <select
                  className="w-full rounded-lg bg-muted/40 ring-1 ring-border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
                  value={selectedAddressId}
                  onChange={(e) => setSelectedAddressId(e.target.value)}
                >
                  {addresses.map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.label ? `${a.label} — ` : ""}
                      {formatAddress(a)}
                    </option>
                  ))}
                  <option value="custom">Enter a different address</option>
                </select>
              )}
              {(selectedAddressId === "custom" || !addresses?.length) && (
                <input
                  className="w-full rounded-lg bg-muted/40 ring-1 ring-border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
                  placeholder="Street address, city"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              )}
              <div className="flex items-center gap-2 pt-2">
                <StickyNote className="h-4 w-4 text-muted-foreground" />
                <h2 className="font-semibold text-sm">Order note (optional)</h2>
              </div>
              <textarea
                className="w-full rounded-lg bg-muted/40 ring-1 ring-border px-4 py-3 text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
                placeholder="Allergies, extra instructions…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </section>

            {/* ─── Coupon / promo code ─── */}
            <section className="rounded-lg bg-card ring-1 ring-border p-4 sm:p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2">
                <TicketPercent className="h-4 w-4 text-[var(--brand-clay)]" />
                <h2 className="font-semibold text-sm">Have a coupon?</h2>
              </div>
              {appliedCoupon ? (
                <div className="flex items-center gap-3 rounded-2xl border border-[var(--brand-forest)]/30 bg-[var(--brand-forest)]/10 px-4 py-3">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--brand-forest)] text-white shrink-0">
                    <Check className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold tabular-nums text-foreground">
                      {appliedCoupon.code}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {appliedCoupon.label}
                    </div>
                  </div>
                  <button
                    onClick={removeCoupon}
                    className="text-xs font-semibold text-muted-foreground hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyCoupon();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      className="flex-1 rounded-lg bg-muted/40 ring-1 ring-border px-4 py-3 text-sm uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
                      placeholder="Enter code"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value);
                        if (couponError) setCouponError(null);
                      }}
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-lg bg-foreground text-background px-5 py-3 text-sm font-semibold hover:opacity-90 transition"
                    >
                      Apply
                    </button>
                  </form>
                  {couponError && (
                    <div className="text-xs font-semibold text-red-600">{couponError}</div>
                  )}
                  <div className="text-[11px] text-muted-foreground">
                    Try <span className="font-semibold text-foreground">WELCOME500</span>,{" "}
                    <span className="font-semibold text-foreground">NAIJA10</span> or{" "}
                    <span className="font-semibold text-foreground">FREEDEL</span>.
                  </div>
                </>
              )}
            </section>

            {/* ─── Delivery Time ─── */}
            <section className="rounded-lg bg-card ring-1 ring-border p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[var(--brand-clay)]" />
                <h2 className="font-semibold text-sm">Delivery Time</h2>
              </div>

              <div className="flex bg-muted/40 p-1 rounded-lg ring-1 ring-border">
                <button
                  type="button"
                  onClick={() => setIsScheduled(false)}
                  className={`flex-1 rounded-xl py-2 text-sm font-semibold transition-all ${!isScheduled ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  ASAP
                </button>
                <button
                  type="button"
                  onClick={() => setIsScheduled(true)}
                  className={`flex-1 rounded-xl py-2 text-sm font-semibold transition-all ${isScheduled ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Schedule
                </button>
              </div>

              {isScheduled && (
                <div className="space-y-2 pt-2 animate-in fade-in slide-in-from-top-2">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Select a date and time
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    min={new Date().toISOString().slice(0, 16)}
                    className="w-full rounded-lg bg-muted/20 ring-1 ring-border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
                  />
                </div>
              )}
            </section>

            {/* ─── Grand total summary — brand-warm accent for instant recognition ─── */}
            <section className="relative space-y-2 overflow-hidden rounded-lg bg-[#171714] p-5 text-white shadow-[0_22px_50px_-34px_rgba(0,0,0,0.75)]">
              <div className="relative flex items-center gap-2 mb-1">
                <div className="text-[10px] uppercase tracking-widest font-bold text-[#f0bd43]">
                  Order summary
                </div>
                <span className="rounded-full bg-white/10 text-white/70 px-2 py-0.5 text-[10px] font-bold">
                  {vendorCarts.length} vendor{vendorCarts.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="relative flex items-center justify-between text-sm">
                <span className="text-white/60">Subtotal</span>
                <span className="font-semibold tabular-nums text-white">
                  {fmtWith(grandSubtotal, primaryCurrency)}
                </span>
              </div>
              <div className="relative flex items-center justify-between text-sm">
                <span className="text-white/60">Delivery</span>
                <span className="font-semibold tabular-nums text-white">
                  {fmtWith(grandDelivery, primaryCurrency)}
                </span>
              </div>
              {appliedCoupon && couponDiscount > 0 && (
                <div className="relative flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-1.5 text-[var(--brand-forest)] font-semibold">
                    <TicketPercent className="h-3.5 w-3.5" />
                    Coupon · {appliedCoupon.code}
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--brand-forest)]">
                    −{fmtWith(couponDiscount, primaryCurrency)}
                  </span>
                </div>
              )}
              <div className="relative flex items-center justify-between pt-3 mt-2 border-t border-white/10">
                <span className="font-bold text-white">Grand total</span>
                <span className="font-display text-3xl font-semibold tabular-nums text-[#f0bd43]">
                  <CountUp
                    key={primaryCurrency}
                    value={grandTotal}
                    format={(n) => fmtWith(n, primaryCurrency)}
                  />
                </span>
              </div>
              {outOfRangeVendors.length > 0 && (
                <div className="relative mt-4 rounded-lg bg-red-500/15 p-3 text-xs leading-relaxed text-red-100 ring-1 ring-red-400/30">
                  <p className="font-bold">Out of delivery range</p>
                  <ul className="mt-1 space-y-0.5">
                    {outOfRangeVendors.map(({ cart, km, radius }) => (
                      <li key={cart.vendorId}>
                        {cart.vendorName} is {km < 10 ? km.toFixed(1) : Math.round(km)} km away but
                        only delivers within {Math.round(radius)} km.
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 opacity-80">
                    Change your delivery address, or remove {outOfRangeVendors.length === 1 ? "it" : "them"} from the cart.
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={placeAllOrders}
                disabled={!canCheckout}
                className="mt-4 hidden w-full items-center justify-center gap-2 rounded-lg bg-white px-5 py-3.5 text-sm font-extrabold text-[#171714] transition hover:bg-[#f5f2e9] disabled:cursor-not-allowed disabled:opacity-45 lg:flex"
              >
                <CreditCard className="h-4 w-4" />
                {placing ? "Placing order..." : "Pay and place order"}
              </button>
            </section>
            <div className="hidden items-center justify-center gap-1.5 text-[10px] text-muted-foreground lg:flex">
              <ShieldCheck className="h-3 w-3 text-[var(--brand-forest)]" />
              Secured checkout · One payment for every vendor
            </div>
          </aside>

          {/* ─── Sticky single-checkout footer ─── */}
          <div className="fixed bottom-[80px] inset-x-0 z-30 pb-[max(env(safe-area-inset-bottom),0.75rem)] px-3 sm:px-5 pointer-events-none lg:hidden">
            <div className="pointer-events-auto mx-auto max-w-2xl">
              <div className="rounded-2xl bg-card border border-border shadow-[0_-8px_30px_-6px_rgba(0,0,0,0.15)] p-3 flex items-center gap-3">
                <div className="min-w-0 flex-1 pl-1">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
                    Grand total
                  </div>
                  <div className="font-display text-lg font-bold tabular-nums truncate">
                    {fmtWith(grandTotal, primaryCurrency)}
                  </div>
                </div>
                <button
                  onClick={placeAllOrders}
                  disabled={!canCheckout}
                  className={`inline-flex items-center gap-2 rounded-2xl px-5 sm:px-6 py-3.5 text-sm font-bold transition-all ${
                    !canCheckout
                      ? "bg-muted text-muted-foreground cursor-not-allowed"
                      : "bg-[#171714] text-white shadow-lg hover:bg-black active:scale-[0.99]"
                  }`}
                >
                  {placing ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      Placing…
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-4 w-4" />
                      Checkout
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </RoleShell>
    {/* Outside the shell so it covers the header and bottom nav. */}
    <WalletPinDialog
      open={pinOpen}
      title="Authorise payment"
      amountLabel={fmtWith(grandTotal, primaryCurrency)}
      onClose={() => setPinOpen(false)}
      onVerified={() => {
        // Close now: the checkout button shows progress from here.
        setPinOpen(false);
        void payAndPlaceOrders();
      }}
    />
    </>
  );
}
