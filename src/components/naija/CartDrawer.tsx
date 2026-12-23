import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ChevronLeft,
  CreditCard,
  ShieldCheck,
  Store,
  Trash2,
  X,
} from "@/components/icons";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { CheckoutFields } from "@/components/naija/CheckoutFields";
import { QuantityStepper } from "@/components/naija/customer-ui";
import { WalletPinDialog } from "@/components/naija/WalletPinDialog";
import { CountUp } from "@/components/motion/CountUp";
import { closeCartDrawer, openCartDrawer, useCartDrawerOpen } from "@/hooks/useCartDrawer";
import { useCheckout, type Checkout } from "@/hooks/useCheckout";
import { supabase } from "@/integrations/supabase/client";

type Step = "basket" | "checkout";

/** Mounts nothing (and loads nothing) until the cart is opened the first time. */
export function CartDrawerHost() {
  const open = useCartDrawerOpen();
  const [used, setUsed] = useState(false);
  useEffect(() => {
    if (open) setUsed(true);
  }, [open]);
  return open || used ? <CartDrawer open={open} /> : null;
}

/**
 * The desktop cart: slides in over whatever the customer was looking at, and
 * takes them from basket to payment without leaving the page.
 */
function CartDrawer({ open }: { open: boolean }) {
  const checkout = useCheckout();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [step, setStep] = useState<Step>("basket");
  const { vendorCarts, pinOpen, setPinOpen, fmtWith, primaryCurrency, grandTotal } = checkout;
  const count = vendorCarts.reduce((n, c) => n + c.items.reduce((s, i) => s + i.quantity, 0), 0);
  const empty = vendorCarts.length === 0;
  const shown: Step = empty ? "basket" : step;

  // Following any link inside the cart leaves the page, so get out of the way.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const openedOn = useRef(pathname);
  useEffect(() => {
    if (openedOn.current === pathname) return;
    openedOn.current = pathname;
    closeCartDrawer();
  }, [pathname]);

  const goToCheckout = async () => {
    // Shop pages are public, so the cart can be filled before signing in.
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      closeCartDrawer();
      navigate({ to: "/auth" });
      return;
    }
    setStep("checkout");
  };

  const slide = (from: number) =>
    reduced
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
      : {
          initial: { opacity: 0, x: from },
          animate: { opacity: 1, x: 0 },
          exit: { opacity: 0, x: from },
        };

  return (
    <>
      <Sheet
        // The PIN dialog takes over the screen, then hands back if cancelled.
        open={open && !pinOpen}
        onOpenChange={(next) => {
          if (next) return;
          closeCartDrawer();
          setStep("basket");
        }}
      >
        <SheetContent
          side="right"
          hideClose
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => {
            if (!pinOpen) return;
            // We closed to make way for the PIN box, so typing should go there.
            event.preventDefault();
            document.querySelector<HTMLInputElement>("[data-wallet-pin]")?.focus();
          }}
          className="flex w-full flex-col gap-0 overflow-hidden bg-background p-0 sm:inset-y-3 sm:right-3 sm:h-auto sm:w-[27.5rem] sm:max-w-none sm:rounded-3xl"
        >
          <header className="flex shrink-0 items-center gap-3 px-5 pb-3 pt-5">
            {shown === "checkout" && (
              <button
                type="button"
                onClick={() => setStep("basket")}
                aria-label="Back to your cart"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card shadow-card transition hover:bg-muted"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <SheetTitle className="font-display text-xl font-bold tracking-tight">
                {shown === "checkout" ? "Checkout" : "Your cart"}
              </SheetTitle>
              <SheetDescription className="text-xs">
                {empty
                  ? "Nothing in here yet"
                  : `${count} item${count === 1 ? "" : "s"} from ${vendorCarts.length} shop${vendorCarts.length === 1 ? "" : "s"}`}
              </SheetDescription>
            </div>
            <SheetClose
              aria-label="Close cart"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card shadow-card transition hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </SheetClose>
          </header>

          {empty ? (
            <EmptyBasket />
          ) : (
            <>
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.div
                    key={shown}
                    {...slide(shown === "checkout" ? 32 : -32)}
                    transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                    className="h-full space-y-4 overflow-y-auto overscroll-contain [scrollbar-width:thin] px-5 pb-6 pt-2"
                  >
                    {shown === "basket" ? (
                      <Basket checkout={checkout} />
                    ) : (
                      <CheckoutFields checkout={checkout} />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
              <Totals checkout={checkout} step={shown} onCheckout={() => void goToCheckout()} />
            </>
          )}
        </SheetContent>
      </Sheet>
      <WalletPinDialog
        open={pinOpen}
        title="Authorise payment"
        amountLabel={fmtWith(grandTotal, primaryCurrency)}
        onClose={() => setPinOpen(false)}
        onVerified={async () => {
          setPinOpen(false);
          // Keep the cart on screen so the button can show progress.
          openCartDrawer();
          await checkout.payAndPlaceOrders();
          closeCartDrawer();
          setStep("basket");
        }}
      />
    </>
  );
}

function Basket({ checkout }: { checkout: Checkout }) {
  const { vendorCarts, vendorMeta, fmtWith, setQuantity, removeItem, clearVendorCart } = checkout;
  return (
    <>
      {vendorCarts.map((cart) => {
        const meta = vendorMeta?.[cart.vendorId];
        const logo = meta?.logo_url || meta?.cover_image_url;
        const subtotal = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
        const short = cart.minOrder - subtotal;
        return (
          <section key={cart.vendorId} className="rounded-3xl bg-card p-4 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <Link
                to="/vendor/$slug"
                params={{ slug: cart.vendorSlug }}
                className="group flex min-w-0 items-center gap-2.5"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[var(--brand-clay)]">
                  {logo ? (
                    <img src={logo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Store className="h-4 w-4" />
                  )}
                </span>
                <span className="truncate text-sm font-bold group-hover:underline">
                  {cart.vendorName}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => clearVendorCart(cart.vendorId)}
                className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:bg-red-500/10 hover:text-red-600"
              >
                Clear
              </button>
            </div>

            <ul className="mt-1">
              <AnimatePresence initial={false}>
                {cart.items.map((item) => (
                  <motion.li
                    key={item.menuItemId}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="group/item flex items-center gap-3 pt-3">
                      <Link
                        to="/vendor/$slug/item/$itemId"
                        params={{ slug: cart.vendorSlug, itemId: item.menuItemId }}
                        aria-label={`View ${item.name}`}
                        className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-muted"
                      >
                        {item.imageUrl && (
                          <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="line-clamp-2 text-sm font-semibold leading-snug">
                            {item.name}
                          </span>
                          <span className="shrink-0 text-sm font-bold tabular-nums">
                            {fmtWith(item.price * item.quantity, cart.currency)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <QuantityStepper
                            value={item.quantity}
                            onChange={(next) => setQuantity(cart.vendorId, item.menuItemId, next)}
                            size="sm"
                          />
                          <button
                            type="button"
                            onClick={() => removeItem(cart.vendorId, item.menuItemId)}
                            aria-label={`Remove ${item.name}`}
                            className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-red-500/10 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>

            {short > 0 && (
              <p className="mt-3 rounded-2xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900">
                Add {fmtWith(short, cart.currency)} more to reach this shop's minimum order.
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}

function Totals({
  checkout,
  step,
  onCheckout,
}: {
  checkout: Checkout;
  step: Step;
  onCheckout: () => void;
}) {
  const {
    fmtWith,
    primaryCurrency,
    grandSubtotal,
    grandDelivery,
    grandTotal,
    couponDiscount,
    appliedCoupon,
    failingVendors,
    outOfRangeVendors,
    canCheckout,
    placing,
    placeAllOrders,
  } = checkout;
  const money = (n: number) => fmtWith(n, primaryCurrency);

  return (
    <footer className="relative z-10 shrink-0 bg-card px-5 pb-5 pt-4 shadow-[0_-16px_32px_-24px_rgba(0,0,0,0.35)]">
      <dl className="space-y-1.5 text-sm">
        <Line label="Subtotal" value={money(grandSubtotal)} />
        <Line label="Delivery" value={grandDelivery === 0 ? "Free" : money(grandDelivery)} />
        {appliedCoupon && couponDiscount > 0 && (
          <Line label={`Coupon ${appliedCoupon.code}`} value={`−${money(couponDiscount)}`} />
        )}
        <div className="flex items-baseline justify-between pt-1.5">
          <dt className="font-bold">Total</dt>
          <dd className="font-display text-2xl font-bold tabular-nums tracking-tight">
            <CountUp key={primaryCurrency} value={grandTotal} format={money} />
          </dd>
        </div>
      </dl>

      {step === "checkout" && outOfRangeVendors.length > 0 && (
        <div className="mt-3 rounded-2xl bg-red-500/10 px-3 py-2.5 text-xs leading-relaxed text-red-700">
          {outOfRangeVendors.map(({ cart, km, radius }) => (
            <p key={cart.vendorId}>
              <b>{cart.vendorName}</b> is {km < 10 ? km.toFixed(1) : Math.round(km)} km away and
              only delivers within {Math.round(radius)} km. Change the address or remove it.
            </p>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={step === "basket" ? onCheckout : placeAllOrders}
        disabled={step === "basket" ? failingVendors.length > 0 : !canCheckout}
        className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[var(--brand-clay)] px-5 text-sm font-bold text-white transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {step === "basket" ? (
          <>
            Go to checkout <ArrowRight className="h-4 w-4" />
          </>
        ) : (
          <>
            <CreditCard className="h-4 w-4" />
            {placing ? "Placing order…" : "Pay and place order"}
          </>
        )}
      </button>
      {step === "checkout" && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" /> Paid from your wallet with your PIN
        </p>
      )}
    </footer>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

function EmptyBasket() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 pb-16 text-center">
      <img
        src="/landing/categories/jollof.png"
        alt=""
        className="h-36 w-36 rounded-full object-cover shadow-float"
      />
      <h3 className="mt-6 font-display text-lg font-bold">Your cart is empty</h3>
      <p className="mt-1 max-w-[16rem] text-sm text-muted-foreground">
        Add a dish or some groceries and they'll show up here.
      </p>
      <Link
        to="/discover"
        onClick={closeCartDrawer}
        className="mt-5 rounded-full bg-foreground px-6 py-3 text-sm font-bold text-background transition hover:opacity-90"
      >
        Find something to eat
      </Link>
    </div>
  );
}
