import { CalendarClock, Check, MapPin, StickyNote, TicketPercent } from "@/components/icons";
import type { Checkout } from "@/hooks/useCheckout";

/** Address, note, coupon and timing. Used by the cart page and the cart drawer. */
export function CheckoutFields({ checkout }: { checkout: Checkout }) {
  const {
    addresses,
    address,
    setAddress,
    selectedAddressId,
    setSelectedAddressId,
    formatAddress,
    note,
    setNote,
    isScheduled,
    setIsScheduled,
    scheduleTime,
    setScheduleTime,
    couponInput,
    setCouponInput,
    couponError,
    setCouponError,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
  } = checkout;

  return (
    <>
      <section className="rounded-2xl bg-card p-4 sm:p-5 space-y-3 shadow-card">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-[var(--brand-clay)]" />
          <h2 className="font-semibold text-sm">Delivery address</h2>
        </div>
        {addresses && addresses.length > 0 && (
          <select
            className="w-full rounded-lg bg-muted/60 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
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
            className="w-full rounded-lg bg-muted/60 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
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
          className="w-full rounded-lg bg-muted/60 px-4 py-3 text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
          placeholder="Allergies, extra instructions…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </section>

      {/* ─── Coupon / promo code ─── */}
      <section className="rounded-2xl bg-card p-4 sm:p-5 space-y-3 shadow-card">
        <div className="flex items-center gap-2">
          <TicketPercent className="h-4 w-4 text-[var(--brand-clay)]" />
          <h2 className="font-semibold text-sm">Have a coupon?</h2>
        </div>
        {appliedCoupon ? (
          <div className="flex items-center gap-3 rounded-2xl bg-[var(--brand-forest)]/10 px-4 py-3">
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
                className="flex-1 rounded-lg bg-muted/60 px-4 py-3 text-sm uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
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
            {couponError && <div className="text-xs font-semibold text-red-600">{couponError}</div>}
            <div className="text-[11px] text-muted-foreground">
              Try <span className="font-semibold text-foreground">WELCOME500</span>,{" "}
              <span className="font-semibold text-foreground">NAIJA10</span> or{" "}
              <span className="font-semibold text-foreground">FREEDEL</span>.
            </div>
          </>
        )}
      </section>

      {/* ─── Delivery Time ─── */}
      <section className="rounded-2xl bg-card p-4 sm:p-5 shadow-card space-y-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[var(--brand-clay)]" />
          <h2 className="font-semibold text-sm">Delivery Time</h2>
        </div>

        <div className="flex bg-muted/60 p-1 rounded-lg ">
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
              className="w-full rounded-lg bg-muted/60 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-clay)] text-foreground"
            />
          </div>
        )}
      </section>
    </>
  );
}
