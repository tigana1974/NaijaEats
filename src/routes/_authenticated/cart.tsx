import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2, Store, ShieldCheck, CreditCard, TicketPercent } from "@/components/icons";
import { useCheckout } from "@/hooks/useCheckout";
import { standardDeliveryFee } from "@/lib/delivery";
import { RoleShell } from "@/components/naija/RoleShell";
import { CheckoutFields } from "@/components/naija/CheckoutFields";
import { QuantityStepper } from "@/components/naija/customer-ui";
import { AnimatePresence, motion } from "motion/react";
import { PlateTumble } from "@/components/motion/PlateTumble";
import { CountUp } from "@/components/motion/CountUp";
import { WalletPinDialog } from "@/components/naija/WalletPinDialog";

export const Route = createFileRoute("/_authenticated/cart")({
  component: CartPage,
});

/** The full-page cart. Desktop normally uses the CartDrawer instead. */
function CartPage() {
  const checkout = useCheckout();
  const {
    vendorCarts,
    vendorMeta,
    setQuantity,
    removeItem,
    clearVendorCart,
    fmtWith,
    primaryCurrency,
    grandSubtotal,
    grandDelivery,
    grandTotal,
    couponDiscount,
    appliedCoupon,
    outOfRangeVendors,
    canCheckout,
    placing,
    pinOpen,
    setPinOpen,
    placeAllOrders,
    payAndPlaceOrders,
  } = checkout;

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
          <header className="lg:col-span-2">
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
                  className="overflow-hidden rounded-lg bg-card shadow-[0_16px_35px_-30px_rgba(0,0,0,0.5)]"
                >
                  {/* Vendor header — real logo + name */}
                  <div className="px-4 pb-1 pt-4 flex items-center justify-between gap-3">
                    <Link
                      to="/vendor/$slug"
                      params={{ slug: cart.vendorSlug }}
                      className="flex items-center gap-2.5 min-w-0 group"
                    >
                      <span className="h-10 w-10 shrink-0 rounded-full overflow-hidden bg-muted grid place-items-center">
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
                          className="h-16 w-16 shrink-0 rounded-lg bg-muted overflow-hidden block"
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
                  <div className="bg-muted/20 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      Subtotal{" "}
                      <span className="font-semibold text-foreground">{fmt(subtotal)}</span>
                      <span className="mx-2 opacity-40">·</span>
                      Delivery{" "}
                      {vendorMeta?.[cart.vendorId]?.offers_free_delivery ? (
                        <span className="font-semibold text-foreground">
                          <span className="line-through text-muted-foreground mr-1.5">
                            {fmt(standardDeliveryFee(cart.currency))}
                          </span>
                          Free
                        </span>
                      ) : (
                        <span className="font-semibold text-foreground">
                          {fmt(standardDeliveryFee(cart.currency))}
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
            <CheckoutFields checkout={checkout} />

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
                <div className="relative mt-4 rounded-lg bg-red-500/15 p-3 text-xs leading-relaxed text-red-100">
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
              <div className="rounded-2xl bg-card shadow-[0_-8px_30px_-6px_rgba(0,0,0,0.15)] p-3 flex items-center gap-3">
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
