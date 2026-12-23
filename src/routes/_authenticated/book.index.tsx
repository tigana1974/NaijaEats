import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { RoleShell } from "@/components/naija/RoleShell";
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  Search,
  X,
  Check,
  Plus,
  Trash2,
  Utensils,
  Star,
  MapPin,
} from "@/components/icons";
import {
  PiCoffeeDuotone,
  PiForkKnifeDuotone,
  PiMoonStarsDuotone,
  PiCookingPotDuotone,
  PiClockDuotone,
  PiCheckCircleDuotone,
  PiPlusCircleDuotone,
  PiWalletDuotone,
  PiChefHatDuotone,
} from "@/components/icons";
import { toast } from "sonner";
import { useWalletPin } from "@/hooks/useWalletPin";
import { refreshWallet, walletPayOrder } from "@/lib/wallet";
import { PlanCheckoutSheet } from "@/components/naija/PlanCheckoutSheet";
import { celebrate } from "@/components/motion/celebrate";
import {
  createPlanOrder,
  MEAL_HOURS,
  money,
  openSlots,
  quotePlan,
  slotKey as keyFor,
  type MealId,
  type PickedItem,
  type PlanQuote,
  type PlanState,
} from "@/lib/mealPlan";
import { useCountry } from "@/hooks/useCountry";
import { useDrawerOpen } from "@/hooks/useDrawerOpen";
import { dishEgusi, dishJollof, dishPuffpuff } from "@/assets/landing-images";

export const Route = createFileRoute("/_authenticated/book/")({
  component: BookPage,
});

type BookTab = "planner" | "chef";

const TABS = [
  { id: "planner", label: "Meal planner", Icon: Calendar },
  { id: "chef", label: "Book a chef", Icon: PiChefHatDuotone },
] as const;

/**
 * The Book page is two experiences in one: the weekly Meal Planner, and
 * Book a Chef — hiring a chef by the hour for an event or occasion.
 */
function BookPage() {
  const [tab, setTab] = useState<BookTab>("planner");

  return (
    <RoleShell containerClassName="mx-auto w-full max-w-6xl px-4 pb-36 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pb-16 lg:pt-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-bold leading-tight sm:text-4xl">
            {tab === "planner" ? "Plan your week" : "Book a chef"}
          </h1>
          <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">
            {tab === "planner"
              ? "Pick your breakfasts, lunches and dinners, then pay for them all at once."
              : "A private chef for your party, owambe or quiet dinner, booked by the hour."}
          </p>
        </div>
        <div className="flex rounded-full bg-foreground/[0.06] p-1 lg:w-[340px]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[13px] font-bold transition-[color,background-color,box-shadow] duration-200 ${
                tab === t.id
                  ? "bg-card text-foreground shadow-card"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.Icon className="h-[18px] w-[18px]" /> {t.label}
            </button>
          ))}
        </div>
      </header>
      {tab === "planner" ? <MealPlannerSection /> : <BookChefSection />}
    </RoleShell>
  );
}

type Meal = {
  id: MealId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  time: string;
  photo: string;
  suggestion: string;
};

const MEALS: Meal[] = [
  {
    id: "breakfast",
    label: "Breakfast",
    Icon: PiCoffeeDuotone,
    time: "7:00 AM",
    photo: dishPuffpuff,
    suggestion: "Akara and pap, or boli",
  },
  {
    id: "lunch",
    label: "Lunch",
    Icon: PiForkKnifeDuotone,
    time: "1:00 PM",
    photo: dishJollof,
    suggestion: "Jollof rice, or amala",
  },
  {
    id: "dinner",
    label: "Dinner",
    Icon: PiMoonStarsDuotone,
    time: "7:00 PM",
    photo: dishEgusi,
    suggestion: "Egusi, or pepper soup",
  },
];

/** Past-cutoff meals are hidden from today so nobody books food that can't arrive in time. */
function isMealBookableForToday(mealId: MealId, now: Date): boolean {
  return now.getHours() < MEAL_HOURS[mealId].cutoff;
}

/**
 * Real menu item as fetched from Supabase, decorated with the vendor and
 * a computed match score against a meal type (breakfast / lunch / dinner).
 * We compute the score client-side so vendors don't have to tag their items
 * perfectly — a category called "Breakfast" or an item named "Jollof lunch"
 * still surfaces in the right slot.
 */
type VendorMenuItem = {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price: number;
  currency: string;
  tags: string[] | null;
  meal_times: string[];
  vendor: { name: string; slug: string; type: string | null };
  category_name: string | null;
};

/**
 * Rank a menu item by how strongly it matches a meal type:
 *   4 → the vendor explicitly assigned this meal time on the item
 *   3 → item tagged with the meal id
 *   2 → its category name contains the meal id (e.g. "Breakfast menu")
 *   1 → its name or description mentions the meal id
 *   0 → no link; only shown when the vendor didn't assign any meal times
 */
function scoreForMeal(item: VendorMenuItem, meal: MealId): number {
  if (item.meal_times.includes(meal)) return 4;
  const tags = (item.tags ?? []).map((t) => t.toLowerCase());
  if (tags.includes(meal)) return 3;
  const cat = (item.category_name ?? "").toLowerCase();
  if (cat.includes(meal)) return 2;
  const blob = `${item.name} ${item.description ?? ""}`.toLowerCase();
  if (blob.includes(meal)) return 1;
  return 0;
}

/**
 * The vendor's own meal-time assignment is authoritative: a dish tagged only
 * "dinner" never appears in the Breakfast picker. Untagged dishes (legacy or
 * "any time") stay visible everywhere.
 */
function servedAtMeal(item: VendorMenuItem, meal: MealId): boolean {
  return item.meal_times.length === 0 || item.meal_times.includes(meal);
}

const STORAGE_KEY = "naijaeats.mealplan.v1";

function loadPlan(): PlanState {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") return openSlots(raw as PlanState);
  } catch {
    // ignore
  }
  return {};
}

function savePlan(p: PlanState) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
}

function getWeekDates(offset = 0) {
  const today = new Date();
  const day = today.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(today);
  monday.setDate(today.getDate() + mondayOffset + offset * 7);
  monday.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

/** Open on today when it is in view, otherwise on the week's first day. */
function defaultDay(week: Date[]) {
  const today = new Date().toDateString();
  return Math.max(0, week.findIndex((d) => d.toDateString() === today));
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function MealPlannerSection() {
  const [weekOffset, setWeekOffset] = useState(() => {
    const now = new Date();
    const isSunday = now.getDay() === 0;
    const isPastDinner = now.getHours() >= 22; // 22 is dinner cutoff
    // If it's Sunday and dinner cutoff has passed, there are no bookable slots left this week.
    // Default to the next week.
    if (isSunday && isPastDinner) return 1;
    return 0;
  });
  const week = useMemo(() => getWeekDates(weekOffset), [weekOffset]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTime = today.getTime();

  const [selected, setSelected] = useState(() => defaultDay(week));
  const changeWeek = (step: number) => {
    setWeekOffset(weekOffset + step);
    setSelected(defaultDay(getWeekDates(weekOffset + step)));
  };

  const [plan, setPlan] = useState<PlanState>(() => loadPlan());
  const [picker, setPicker] = useState<{ date: Date; meal: Meal } | null>(null);

  useEffect(() => {
    savePlan(plan);
  }, [plan]);

  const totalPlanned = Object.values(plan).reduce((n, arr) => n + (arr?.length ?? 0), 0);
  const totalPrice = Object.values(plan).reduce(
    (sum, arr) => sum + (arr?.reduce((s, item) => s + item.price, 0) ?? 0),
    0,
  );

  const daysWithFullMeals = week.filter((d) =>
    MEALS.every((m) => (plan[keyFor(d, m.id)]?.length ?? 0) > 0),
  ).length;
  const progress = daysWithFullMeals / 7;

  // The plan as it stood when checkout opened, so the sheet stays still while orders are placed.
  const [checkout, setCheckout] = useState<PlanState | null>(null);
  const [paying, setPaying] = useState(false);
  const { askPin, pinDialog } = useWalletPin();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const openCheckout = () => {
    const open = openSlots(plan);
    setPlan(open);
    if (Object.keys(open).length === 0) {
      toast.error("Those meals have closed. Pick another day.");
      return;
    }
    setCheckout(open);
  };

  const removeFromCheckout = (slot: string, itemId: string) => {
    if (!checkout) return;
    const without = (from: PlanState) => {
      const next = { ...from, [slot]: (from[slot] ?? []).filter((i) => i.id !== itemId) };
      if (next[slot].length === 0) delete next[slot];
      return next;
    };
    setPlan(without);
    const next = without(checkout);
    setCheckout(Object.keys(next).length > 0 ? next : null);
  };

  const placePlan = async (agreed: PlanQuote, address: string) => {
    if (!checkout) return;
    setPaying(true);
    let paid = 0;
    let unpaid = false;
    try {
      // Never charge anything other than the total the customer approved.
      const latest = await quotePlan(checkout);
      if (
        latest.total !== agreed.total ||
        latest.unavailable.length > 0 ||
        latest.orders.some((o) => o.issue)
      ) {
        await qc.invalidateQueries({ queryKey: ["meal-plan-quote"] });
        toast.error("Something changed in your plan. Check it again before paying.");
        return;
      }
      const wallet = await refreshWallet();
      if (wallet.balance < latest.total) {
        toast.error(
          `Your wallet is ${money(latest.total - wallet.balance, latest.currency)} short. Top up to continue.`,
        );
        return;
      }

      // Create and pay one at a time. If one fails, everything before it is
      // complete and everything after it is still in the plan, uncharged.
      for (const order of latest.orders) {
        const orderId = await createPlanOrder(order, address);
        unpaid = true;
        // The order exists now, so these dishes must leave the plan or a retry would repeat them.
        setPlan((prev) => {
          const placed = new Set(order.items.map((i) => i.id));
          const rest = (prev[order.slot] ?? []).filter((i) => !placed.has(i.id));
          const next = { ...prev, [order.slot]: rest };
          if (rest.length === 0) delete next[order.slot];
          return next;
        });
        await walletPayOrder(orderId);
        unpaid = false;
        paid += 1;
      }

      setCheckout(null);
      celebrate({
        title: paid === 1 ? "Meal booked" : `${paid} orders booked`,
        body: "Paid from your wallet. Each kitchen has its order.",
      });
      navigate({ to: "/orders" });
    } catch (e) {
      const reason = (e instanceof Error ? e.message : "Something went wrong").replace(/\.$/, "");
      if (paid === 0 && !unpaid) {
        toast.error(`${reason}. Nothing was charged.`);
        return;
      }
      setCheckout(null);
      toast.error(
        [
          reason + ".",
          paid > 0 && `${paid} order${paid === 1 ? " was" : "s were"} booked and paid.`,
          unpaid && "One order may still need paying. Check it in Orders.",
          "Anything not ordered is still in your plan.",
        ]
          .filter(Boolean)
          .join(" "),
        { duration: 12_000 },
      );
      navigate({ to: "/orders" });
    } finally {
      qc.invalidateQueries({ queryKey: ["my-orders"] });
      setPaying(false);
    }
  };

  const handlePay = (quote: PlanQuote, address: string) =>
    askPin({
      amountLabel: money(quote.total, quote.currency),
      onVerified: () => void placePlan(quote, address),
    });

  const weekLabel = `${week[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${week[6].toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;

  const addItem = (date: Date, meal: MealId, item: PickedItem) => {
    setPlan((prev) => {
      const k = keyFor(date, meal);
      const list = prev[k] ?? [];
      if (list.some((i) => i.id === item.id)) {
        toast.info(`${item.name} is already in this slot`);
        return prev;
      }
      toast.success(`Added ${item.name}`);
      return { ...prev, [k]: [...list, item] };
    });
  };

  const removeItem = (date: Date, meal: MealId, itemId: string) => {
    setPlan((prev) => {
      const k = keyFor(date, meal);
      const list = (prev[k] ?? []).filter((i) => i.id !== itemId);
      const next = { ...prev };
      if (list.length === 0) delete next[k];
      else next[k] = list;
      return next;
    });
  };

  const date = week[selected];
  const isToday = date.getTime() === todayTime;
  const isPast = date.getTime() < todayTime;
  // For today, drop any meal slot whose booking window has already passed.
  const now = new Date();
  const mealsForDay = isToday ? MEALS.filter((m) => isMealBookableForToday(m.id, now)) : MEALS;
  const closedCount = MEALS.length - mealsForDay.length;

  return (
    <>
      <div className="mt-7 grid gap-6 lg:mt-9 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
        <div className="min-w-0">
          {/* Week */}
          <section className="rounded-3xl bg-card p-3.5 shadow-card sm:p-5">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 className="text-[15px] font-bold tracking-normal">{weekLabel}</h2>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => changeWeek(-1)}
                  className="grid h-10 w-10 place-items-center rounded-full bg-muted transition-colors hover:bg-foreground/10"
                  aria-label="Previous week"
                >
                  <ChevronRight className="h-4 w-4 rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => changeWeek(1)}
                  className="grid h-10 w-10 place-items-center rounded-full bg-muted transition-colors hover:bg-foreground/10"
                  aria-label="Next week"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1 sm:gap-2">
              {week.map((d, i) => {
                const active = i === selected;
                const planned = MEALS.filter((m) => (plan[keyFor(d, m.id)]?.length ?? 0) > 0);
                return (
                  <button
                    key={d.toISOString()}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${DAY_FULL[i]} ${d.getDate()}, ${planned.length} of 3 meals planned`}
                    onClick={() => setSelected(i)}
                    className={`flex flex-col items-center rounded-2xl py-2.5 transition-[background-color,color,box-shadow] duration-200 ${
                      active
                        ? "bg-[var(--brand-clay)] text-white shadow-[0_12px_24px_-12px_var(--brand-clay)]"
                        : d.getTime() < todayTime
                          ? "text-muted-foreground/60 hover:bg-muted"
                          : "hover:bg-muted"
                    }`}
                  >
                    <span className="text-[11px] font-semibold opacity-80">{DAY_NAMES[i]}</span>
                    <span className="mt-0.5 text-lg font-bold tabular-nums leading-tight">
                      {d.getDate()}
                    </span>
                    <span className="mt-1.5 flex gap-[3px]" aria-hidden="true">
                      {MEALS.map((m) => (
                        <span
                          key={m.id}
                          className={`h-[5px] w-[5px] rounded-full ${
                            planned.includes(m)
                              ? active
                                ? "bg-white"
                                : "bg-[var(--brand-clay)]"
                              : active
                                ? "bg-white/35"
                                : "bg-foreground/12"
                          }`}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected day */}
          <div className="mb-3.5 mt-7 flex items-baseline justify-between gap-3 px-1">
            <h2 className="font-display text-xl font-bold">
              {isToday ? "Today" : DAY_FULL[selected]}
            </h2>
            <span className="text-[13px] font-medium text-muted-foreground">
              {date.toLocaleDateString(undefined, { month: "long", day: "numeric" })}
              {isPast ? ", past" : ""}
            </span>
          </div>

          {mealsForDay.length === 0 ? (
            <div className="rounded-3xl bg-card px-6 py-10 text-center shadow-card">
              <PiClockDuotone className="mx-auto h-9 w-9 text-[var(--brand-clay)]" />
              <p className="mt-3 text-[15px] font-bold">Today's meals have closed</p>
              <p className="mt-1 text-sm text-muted-foreground">Pick another day to keep planning.</p>
            </div>
          ) : (
            <div
              className={`grid gap-3.5 sm:gap-4 ${
                ["", "", "sm:grid-cols-2", "sm:grid-cols-3"][mealsForDay.length]
              }`}
            >
              {mealsForDay.map((meal) => (
                <MealSlot
                  key={meal.id}
                  meal={meal}
                  items={plan[keyFor(date, meal.id)] ?? []}
                  disabled={isPast}
                  onOpen={() => setPicker({ date, meal })}
                  onRemove={(id) => removeItem(date, meal.id, id)}
                />
              ))}
            </div>
          )}
          {closedCount > 0 && mealsForDay.length > 0 && (
            <p className="mt-3 px-1 text-[13px] text-muted-foreground">
              {MEALS.filter((m) => !mealsForDay.includes(m))
                .map((m) => m.label)
                .join(" and ")}{" "}
              {closedCount > 1 ? "have" : "has"} closed for today.
            </p>
          )}
        </div>

        {/* Summary */}
        <aside className="rounded-3xl bg-[#171714] p-6 text-white shadow-float lg:sticky lg:top-24">
          <div className="flex items-center justify-between text-[13px] text-white/65">
            <span>Your plan</span>
            <span className="tabular-nums">
              {totalPlanned} meal{totalPlanned === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-2 font-display text-[34px] font-bold tabular-nums leading-none">
            ₦{totalPrice.toLocaleString()}
          </div>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full origin-left rounded-full bg-[#f0bd43] transition-transform duration-500 ease-[var(--ease-out-strong)]"
              style={{ transform: `scaleX(${Math.min(progress, 1)})` }}
            />
          </div>
          <p className="mt-2.5 text-[13px] text-white/65">
            {daysWithFullMeals === 7
              ? "Every day this week is planned."
              : `${daysWithFullMeals} of 7 days fully planned`}
          </p>
          <button
            type="button"
            onClick={openCheckout}
            disabled={paying || totalPrice <= 0}
            className="mt-6 inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold text-[#171714] transition-colors hover:bg-[#f5f2e9] disabled:bg-white/12 disabled:text-white/50"
          >
            {totalPrice > 0 ? (
              <>
                Review and pay <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              "Add a meal to start"
            )}
          </button>
          <p className="mt-3.5 flex items-center justify-center gap-1.5 text-xs text-white/55">
            <PiWalletDuotone className="h-4 w-4" /> Delivery is added at checkout
          </p>
        </aside>
      </div>

      {picker && (
        <MealPickerSheet
          date={picker.date}
          meal={picker.meal}
          picked={plan[keyFor(picker.date, picker.meal.id)] ?? []}
          onAdd={(item) => addItem(picker.date, picker.meal.id, item)}
          onClose={() => setPicker(null)}
        />
      )}
      {pinDialog}
      {checkout && (
        <PlanCheckoutSheet
          plan={checkout}
          paying={paying}
          onRemove={removeFromCheckout}
          onPay={handlePay}
          onClose={() => setCheckout(null)}
        />
      )}
    </>
  );
}

function MealSlot({
  meal,
  items,
  disabled,
  onOpen,
  onRemove,
}: {
  meal: Meal;
  items: PickedItem[];
  disabled?: boolean;
  onOpen: () => void;
  onRemove: (id: string) => void;
}) {
  const hasItems = items.length > 0;
  const photo = items[0]?.imageUrl ?? meal.photo;
  return (
    <section
      className={`flex flex-col overflow-hidden rounded-3xl bg-card shadow-card ${disabled ? "opacity-60" : ""}`}
    >
      <div className="flex flex-1 sm:flex-col">
        <div className="relative m-2 w-[104px] shrink-0 overflow-hidden rounded-2xl bg-muted sm:aspect-[5/4] sm:w-auto">
          <img
            src={photo}
            alt=""
            loading="lazy"
            className={`absolute inset-0 h-full w-full object-cover ${hasItems ? "" : "saturate-[0.85]"}`}
          />
          {hasItems && (
            <span className="absolute left-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-white">
              <Check className="h-4 w-4" />
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-4 pl-2.5 sm:px-4 sm:pt-2">
          <div className="flex items-center gap-2">
            <meal.Icon className="h-[18px] w-[18px] shrink-0 text-[var(--brand-clay)]" />
            <h3 className="font-display text-base font-bold">{meal.label}</h3>
          </div>
          <p className="mt-1 text-[13px] leading-5 text-muted-foreground sm:mb-4">
            {meal.time}
            <br />
            {hasItems
              ? `${items.length} dish${items.length === 1 ? "" : "es"} added`
              : meal.suggestion}
          </p>
          {!disabled && (
            <button
              type="button"
              onClick={onOpen}
              aria-label={`Add a dish to ${meal.label.toLowerCase()}`}
              className="mt-3 inline-flex h-10 items-center justify-center gap-1.5 self-start rounded-full bg-[var(--brand-clay)]/10 px-4 text-[13px] font-bold text-[var(--brand-clay-dark)] dark:text-[#ff8f8a] transition-colors hover:bg-[var(--brand-clay)]/16 sm:mt-auto sm:w-full sm:self-auto"
            >
              <Plus className="h-4 w-4" /> {hasItems ? "Add more" : "Add a dish"}
            </button>
          )}
        </div>
      </div>

      {hasItems && (
        <ul className="space-y-1 px-2 pb-2">
          {items.map((it) => (
            <li key={it.id} className="flex items-center gap-2.5 rounded-2xl bg-muted/60 p-2">
              <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted">
                {it.imageUrl ? (
                  <img src={it.imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Utensils className="h-4 w-4 text-muted-foreground" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-bold">{it.name}</div>
                <div className="truncate text-xs tabular-nums text-muted-foreground">
                  {it.currency === "GBP" ? "£" : "₦"}
                  {it.price.toLocaleString()}
                  {it.vendorName ? `, ${it.vendorName}` : ""}
                </div>
              </div>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onRemove(it.id)}
                  aria-label={`Remove ${it.name}`}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MealPickerSheet({
  date,
  meal,
  picked,
  onAdd,
  onClose,
}: {
  date: Date;
  meal: Meal;
  picked: PickedItem[];
  onAdd: (item: PickedItem) => void;
  onClose: () => void;
}) {
  useDrawerOpen();
  const [query, setQuery] = useState("");

  // Live catalogue — every available item from every approved vendor.
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["book-catalogue"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("menu_items")
        .select(
          "id, name, description, image_url, price, currency, tags, meal_times, is_available, vendors!inner(name, slug, status, type), menu_categories(name)",
        )
        .eq("is_available", true)
        .eq("vendors.status", "approved")
        .order("is_featured", { ascending: false })
        .limit(400);
      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        image_url: row.image_url,
        price: Number(row.price),
        currency: row.currency,
        tags: row.tags,
        meal_times: (row.meal_times as string[] | null) ?? [],
        vendor: {
          name: row.vendors?.name ?? "",
          slug: row.vendors?.slug ?? "",
          type: row.vendors?.type ?? null,
        },
        category_name: row.menu_categories?.name ?? null,
      })) as VendorMenuItem[];
    },
    staleTime: 5 * 60 * 1000,
  });

  // Vendors assign meal times to each dish; the picker only shows dishes the
  // vendor serves at this slot (untagged dishes count as "any time"). Within
  // that, stronger matches float to the top.
  const ranked = useMemo(() => {
    const q = query.trim().toLowerCase();
    const withScore = items
      .filter((it) => servedAtMeal(it, meal.id))
      .map((it) => ({ item: it, score: scoreForMeal(it, meal.id) }));
    const searched = q
      ? withScore.filter(({ item }) =>
          (item.name + " " + (item.description ?? "") + " " + item.vendor.name)
            .toLowerCase()
            .includes(q),
        )
      : withScore;
    // Sort: strongest meal match first, then alphabetical.
    return searched
      .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
      .map((r) => r.item);
  }, [items, meal.id, query]);

  const currencySymbol = (c: string) => (c === "GBP" ? "£" : "₦");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[85dvh] bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom-4 duration-200">
        {/* Drag handle — gives a mobile sheet feel and visually separates the header from the viewport edge */}
        <div className="sm:hidden pt-3 pb-2 grid place-items-center shrink-0">
          <span className="h-1 w-10 rounded-full bg-zinc-300" />
        </div>

        {/* Header — the "Add to {meal}" title sits comfortably on its own row */}
        <div
          className="shrink-0 px-4 pb-3 pt-3 sm:px-5 sm:pt-5"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-zinc-800 shadow-sm shrink-0">
              <meal.Icon className="h-6 w-6" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="font-display text-lg sm:text-xl font-bold text-zinc-900 leading-snug mt-0.5">
                Add to {meal.label.toLowerCase()}
              </div>
              <div className="text-[13px] text-muted-foreground">
                {date.toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                })}
                , {meal.time}
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="grid h-9 w-9 place-items-center rounded-full bg-white hover:bg-zinc-100 transition shadow-sm shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search — its own strip directly below the header, sticky so it stays visible while scrolling */}
        <div className="px-4 pb-3 sm:px-5">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-zinc-500 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any dish, chef, or restaurant"
              className="h-12 w-full rounded-2xl bg-muted pl-11 pr-10 text-base outline-none transition-shadow focus:ring-2 focus:ring-[var(--brand-clay)]/35 sm:text-sm"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 transition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {isLoading ? (
            <ul className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <li
                  key={i}
                  className="w-full flex items-center gap-3 rounded-2xl p-3 bg-white animate-pulse shadow-card"
                >
                  <span className="h-14 w-14 rounded-2xl bg-muted shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-2/3 bg-muted rounded-full" />
                    <div className="h-2.5 w-1/2 bg-muted/70 rounded-full" />
                    <div className="h-3 w-16 bg-muted rounded-full" />
                  </div>
                </li>
              ))}
            </ul>
          ) : ranked.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              <PiCookingPotDuotone className="h-10 w-10 mx-auto text-zinc-300" />
              <p className="mt-2 font-semibold text-zinc-700">
                {query ? "Nothing matches" : "No dishes available yet"}
              </p>
              <p className="text-xs mt-1">
                {query
                  ? "Try a different search or clear it to see everything."
                  : "Come back soon — chefs are still adding their menus."}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {ranked.map((item) => {
                const already = picked.some((p) => p.id === item.id);
                const symbol = currencySymbol(item.currency);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() =>
                        onAdd({
                          id: item.id,
                          name: item.name,
                          sub: item.vendor.name || item.description || "",
                          price: item.price,
                          imageUrl: item.image_url,
                          currency: item.currency,
                          vendorName: item.vendor.name,
                          vendorSlug: item.vendor.slug,
                        })
                      }
                      disabled={already}
                      className={`w-full flex items-center gap-3 rounded-2xl p-3 text-left transition-all ${
                        already
                          ? "bg-emerald-50 cursor-default"
                          : "hover:bg-muted/70"
                      }`}
                    >
                      <span className="h-14 w-14 shrink-0 rounded-2xl overflow-hidden bg-muted grid place-items-center">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Utensils className="h-6 w-6 text-zinc-400" />
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-zinc-900 truncate">{item.name}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {item.vendor.name}
                          {item.category_name ? ` · ${item.category_name}` : ""}
                        </div>
                        <div className="text-xs font-bold text-[var(--brand-clay)] tabular-nums mt-0.5">
                          {symbol}
                          {item.price.toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${
                          already
                            ? "bg-emerald-500 text-white"
                            : "bg-[var(--brand-clay)]/10 text-[var(--brand-clay)]"
                        }`}
                      >
                        {already ? (
                          <PiCheckCircleDuotone className="h-5 w-5" />
                        ) : (
                          <PiPlusCircleDuotone className="h-5 w-5" />
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 bg-card p-4 shadow-[0_-12px_30px_-20px_rgba(0,0,0,0.25)]">
          <div className="flex-1 min-w-0">
            <div className="text-xs text-muted-foreground">Added</div>
            <div className="text-sm font-bold truncate">
              {picked.length === 0
                ? "Nothing yet"
                : `${picked.length} item${picked.length === 1 ? "" : "s"}`}
            </div>
          </div>
          <Link
            to="/search"
            className="rounded-full bg-zinc-100 text-zinc-800 px-4 py-2 text-xs font-bold hover:bg-zinc-200 transition inline-flex items-center gap-1.5"
          >
            Browse chefs <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-zinc-900 text-white px-4 py-2 text-xs font-bold hover:bg-zinc-800 transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── Book a Chef ───────────────────────────── */

type EventChef = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  cover_image_url: string | null;
  logo_url: string | null;
  rating: number | null;
  currency: string;
  hourly_rate: number;
  event_services: string | null;
  tagline: string | null;
};

function BookChefSection() {
  const [country] = useCountry();
  const [booking, setBooking] = useState<EventChef | null>(null);

  const { data: chefs = [], isLoading } = useQuery({
    queryKey: ["event-chefs", country],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendors")
        .select(
          "id, name, slug, city, cover_image_url, logo_url, rating, currency, hourly_rate, event_services, tagline",
        )
        .eq("type", "chef")
        .eq("status", "approved")
        .eq("country", country)
        .not("hourly_rate", "is", null)
        .order("rating", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((c: any) => ({
        ...c,
        hourly_rate: Number(c.hourly_rate),
      })) as EventChef[];
    },
  });

  return (
    <div className="lg:pt-2">
      {/* Chef grid */}
      <div className="mt-6">
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[4/5] animate-pulse rounded-3xl bg-foreground/[0.06]" />
            ))}
          </div>
        ) : chefs.length === 0 ? (
          <div className="rounded-lg bg-card p-8 text-center shadow-card">
            <PiChefHatDuotone className="h-10 w-10 mx-auto text-zinc-300" />
            <p className="mt-2 font-semibold text-zinc-700">
              No chefs are taking event bookings yet
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Chefs appear here once they publish an hourly rate. Check back soon.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {chefs.map((chef) => {
              const symbol = chef.currency === "GBP" ? "£" : "₦";
              return (
                <article
                  key={chef.id}
                  className="group flex flex-col overflow-hidden rounded-3xl bg-card shadow-card transition-shadow duration-300 hover:shadow-float"
                >
                  <div className="relative m-2 aspect-[4/3] overflow-hidden rounded-2xl bg-muted">
                    {chef.cover_image_url ? (
                      <img
                        src={chef.cover_image_url}
                        alt={chef.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-out-strong)] group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-muted-foreground/50">
                        <PiChefHatDuotone className="h-12 w-12" />
                      </div>
                    )}
                    {chef.rating != null && (
                      <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-zinc-900">
                        <Star className="h-3.5 w-3.5 text-amber-500" />
                        {Number(chef.rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col px-4 pb-4 pt-2">
                    <h3 className="truncate font-display text-lg font-bold">{chef.name}</h3>
                    {chef.city && (
                      <div className="mt-0.5 flex items-center gap-1 text-[13px] text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" /> {chef.city}
                      </div>
                    )}
                    {(chef.event_services || chef.tagline) && (
                      <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-muted-foreground">
                        {chef.event_services || chef.tagline}
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                      <div className="font-display text-lg font-bold tabular-nums">
                        {symbol}
                        {chef.hourly_rate.toLocaleString()}
                        <span className="text-[13px] font-medium text-muted-foreground"> / hour</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBooking(chef)}
                        aria-label={`Book ${chef.name}`}
                        className="h-11 rounded-full bg-[#171714] px-6 text-sm font-bold text-white transition-colors hover:bg-black"
                      >
                        Book
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <MyChefBookings />

      {booking && <ChefBookingModal chef={booking} onClose={() => setBooking(null)} />}
    </div>
  );
}

type BusySlot = { start: string; end: string; source: "booking" | "block" };

const timeToMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

function ChefBookingModal({ chef, onClose }: { chef: EventChef; onClose: () => void }) {
  useDrawerOpen();
  const qc = useQueryClient();
  const symbol = chef.currency === "GBP" ? "£" : "₦";
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("12:00");
  const [hours, setHours] = useState(3);
  const [guests, setGuests] = useState("");
  const [note, setNote] = useState("");
  // "rate" = pay the chef's advertised hourly rate; "offer" = bid your own
  // total, which the chef can accept, decline, or counter.
  const [priceMode, setPriceMode] = useState<"rate" | "offer">("rate");
  const [offerAmount, setOfferAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Times already taken on the chosen date — existing bookings plus
  // admin/chef-declared unavailable windows.
  const { data: busySlots } = useQuery({
    queryKey: ["chef-busy-slots", chef.id, eventDate],
    enabled: !!eventDate,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("chef_busy_slots", {
        p_chef_id: chef.id,
        p_date: eventDate,
      });
      if (error) throw error;
      return (data ?? []) as BusySlot[];
    },
  });

  const requestedStart = timeToMin(startTime || "00:00");
  const requestedEnd = Math.min(requestedStart + Math.max(0, hours) * 60, 1439);
  const conflict = (busySlots ?? []).find(
    (s) => requestedStart < timeToMin(s.end) && requestedEnd > timeToMin(s.start),
  );

  const rateTotal = Math.max(0, hours) * chef.hourly_rate;
  const offerTotal = Number(offerAmount) || 0;
  const total = priceMode === "offer" ? offerTotal : rateTotal;
  const minDate = new Date().toISOString().split("T")[0];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventDate) return void toast.error("Pick a date for your event");
    if (hours <= 0) return void toast.error("How many hours do you need the chef?");
    if (conflict)
      return void toast.error(
        `${chef.name.split(" ")[0]} is unavailable ${conflict.start}–${conflict.end} that day — pick another time`,
      );
    if (priceMode === "offer" && offerTotal <= 0)
      return void toast.error("Enter the amount you'd like to offer");
    setSubmitting(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error("Not signed in");
      const { error } = await supabase.from("chef_bookings").insert({
        customer_id: uid,
        chef_id: chef.id,
        event_date: eventDate,
        start_time: startTime || null,
        hours,
        guests: guests ? Number(guests) : null,
        note: note.trim() || null,
        currency: chef.currency,
        hourly_rate: chef.hourly_rate,
        total,
        offer_total: priceMode === "offer" ? offerTotal : null,
      });
      if (error) throw error;
      toast.success(
        priceMode === "offer"
          ? `Offer sent — ${chef.name} can accept, decline, or counter`
          : `Request sent — ${chef.name} will confirm your booking`,
      );
      qc.invalidateQueries({ queryKey: ["my-chef-bookings"] });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send booking");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <form
        onSubmit={submit}
        className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
      >
        <div className="flex items-center gap-3 px-5 pb-1 pt-5">
          {chef.logo_url || chef.cover_image_url ? (
            <img
              src={chef.logo_url ?? chef.cover_image_url ?? undefined}
              alt={chef.name}
              className="h-11 w-11 rounded-2xl object-cover shrink-0 ring-2 ring-[var(--brand-clay)]/20"
            />
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--brand-clay)]/10 text-[var(--brand-clay)] shrink-0">
              <PiChefHatDuotone className="h-6 w-6" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="font-display text-lg font-bold truncate">Book {chef.name}</div>
            <div className="text-xs text-muted-foreground">
              {symbol}
              {chef.hourly_rate.toLocaleString()}/hour{chef.city ? ` · ${chef.city}` : ""}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-zinc-200 transition shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-bold text-muted-foreground mb-1 block">Event date</span>
              <input
                type="date"
                required
                min={minDate}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full h-11 rounded-xl bg-muted px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-muted-foreground mb-1 block">Start time</span>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={`h-12 w-full rounded-2xl bg-muted px-4 text-base outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35 sm:text-sm ${conflict ? "ring-2 ring-red-400" : ""}`}
              />
            </label>
          </div>

          {/* Availability for the chosen day */}
          {eventDate && (
            <div
              className={`rounded-2xl p-3.5 ${conflict ? "bg-red-50" : "bg-emerald-50"}`}
            >
              {(busySlots ?? []).length === 0 ? (
                <div className="text-xs font-semibold text-emerald-700">
                  {chef.name.split(" ")[0]} is free all day — pick any time.
                </div>
              ) : (
                <>
                  <div
                    className={`text-xs font-bold ${conflict ? "text-red-700" : "text-zinc-700"}`}
                  >
                    {conflict
                      ? `That time is taken (${conflict.start}–${conflict.end}). Choose a free window:`
                      : "Already booked that day — avoid these times:"}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(busySlots ?? []).map((s, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-white text-red-600 px-2.5 py-1 text-[11px] font-bold tabular-nums"
                      >
                        <X className="h-3 w-3" /> {s.start}–{s.end}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-bold text-muted-foreground mb-1 block">
                Hours needed
              </span>
              <input
                type="number"
                min={1}
                max={24}
                required
                value={hours || ""}
                onChange={(e) => setHours(Number(e.target.value))}
                className="w-full h-11 rounded-xl bg-muted px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-muted-foreground mb-1 block">
                Guests (approx.)
              </span>
              <input
                type="number"
                min={1}
                placeholder="e.g. 25"
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                className="w-full h-11 rounded-xl bg-muted px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-bold text-muted-foreground mb-1 block">
              Tell the chef about your occasion
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="e.g. Birthday party — we'd love a live jollof station and small chops"
              className="w-full resize-none rounded-2xl bg-muted px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35 sm:text-sm"
            />
          </label>

          {/* Pricing: chef's rate, or bid your own price */}
          <div>
            <div className="flex rounded-full bg-muted p-1">
              {(
                [
                  { id: "rate", label: "Chef's rate" },
                  { id: "offer", label: "Make an offer" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPriceMode(m.id)}
                  className={`flex-1 rounded-full py-2 text-xs font-bold transition ${
                    priceMode === m.id ? "bg-white shadow-sm text-zinc-900" : "text-zinc-500"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {priceMode === "offer" && (
              <div className="mt-3">
                <label className="block">
                  <span className="text-xs font-bold text-muted-foreground mb-1 block">
                    Your offer for the whole job ({symbol})
                  </span>
                  <input
                    type="number"
                    min={1}
                    placeholder={`Chef's rate would be ${symbol}${rateTotal.toLocaleString()}`}
                    value={offerAmount}
                    onChange={(e) => setOfferAmount(e.target.value)}
                    className="w-full h-11 rounded-xl bg-muted px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--brand-clay)]/35"
                  />
                </label>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {chef.name.split(" ")[0]} can accept your offer, decline it, or send you a
                  counter-offer.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-muted/50 p-4 flex items-center justify-between">
            <div className="text-sm">
              <div className="font-bold">
                {priceMode === "offer" ? "Your offer" : "Estimated total"}
              </div>
              <div className="text-xs text-muted-foreground">
                {priceMode === "offer"
                  ? `Chef's rate: ${symbol}${rateTotal.toLocaleString()} for ${hours || 0} hr${hours === 1 ? "" : "s"}`
                  : `${hours || 0} hr${hours === 1 ? "" : "s"} × ${symbol}${chef.hourly_rate.toLocaleString()}`}
              </div>
            </div>
            <div className="font-display text-2xl font-extrabold tabular-nums">
              {symbol}
              {total.toLocaleString()}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !!conflict}
            className="w-full rounded-full bg-[var(--brand-clay)] py-3.5 text-sm font-bold text-white shadow-lg shadow-[var(--brand-clay)]/30 transition hover:scale-[1.01] active:scale-95 disabled:opacity-60"
          >
            {submitting
              ? "Sending…"
              : conflict
                ? "Time unavailable — pick another"
                : priceMode === "offer"
                  ? "Send offer"
                  : "Send booking request"}
          </button>
          <p className="text-[11px] text-center text-muted-foreground">
            The chef confirms first — you'll only pay once your booking is accepted.
          </p>
        </div>
      </form>
    </div>
  );
}

function MyChefBookings() {
  const qc = useQueryClient();
  const { data: bookings = [] } = useQuery({
    queryKey: ["my-chef-bookings"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return [];
      const { data, error } = await supabase
        .from("chef_bookings")
        .select("*, vendors:chef_id(name, logo_url)")
        .eq("customer_id", uid)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  const cancel = async (id: string) => {
    const { error } = await supabase
      .from("chef_bookings")
      .update({ status: "cancelled" })
      .eq("id", id);
    if (error) return void toast.error(error.message);
    toast.success("Booking cancelled");
    qc.invalidateQueries({ queryKey: ["my-chef-bookings"] });
  };

  const acceptCounter = async (b: any) => {
    const { error } = await supabase
      .from("chef_bookings")
      .update({ status: "accepted", total: b.counter_total })
      .eq("id", b.id);
    if (error) return void toast.error(error.message);
    toast.success("Counter-offer accepted — booking confirmed");
    qc.invalidateQueries({ queryKey: ["my-chef-bookings"] });
  };

  if (bookings.length === 0) return null;

  const statusCls: Record<string, string> = {
    pending: "bg-amber-100 text-amber-900",
    accepted: "bg-green-100 text-green-800",
    declined: "bg-red-100 text-red-800",
    countered: "bg-purple-100 text-purple-800",
    completed: "bg-blue-100 text-blue-800",
    cancelled: "bg-zinc-100 text-zinc-600",
  };

  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold text-zinc-900 mb-3">My chef bookings</h2>
      <div className="space-y-3">
        {bookings.map((b: any) => {
          const symbol = b.currency === "GBP" ? "£" : "₦";
          return (
            <div key={b.id} className="rounded-3xl bg-card p-4 shadow-card">
              <div className="flex items-center gap-3">
                <span className="h-11 w-11 shrink-0 rounded-2xl overflow-hidden bg-muted grid place-items-center">
                  {b.vendors?.logo_url ? (
                    <img src={b.vendors.logo_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <PiChefHatDuotone className="h-6 w-6 text-zinc-400" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate">{b.vendors?.name ?? "Chef"}</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(b.event_date).toLocaleDateString([], {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                    {b.start_time ? ` · ${b.start_time}` : ""} · {Number(b.hours)} hr
                    {Number(b.hours) > 1 ? "s" : ""} · {symbol}
                    {Number(b.total).toLocaleString()}
                    {b.offer_total != null && b.status === "pending" ? " (your offer)" : ""}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusCls[b.status] ?? "bg-muted"}`}
                  >
                    {b.status === "countered" ? "Counter-offer" : b.status}
                  </span>
                  {b.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => cancel(b.id)}
                      className="text-[11px] font-semibold text-zinc-400 hover:text-red-600 transition"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {b.status === "countered" && b.counter_total != null && (
                <div className="mt-3 rounded-xl bg-purple-50 p-3">
                  <div className="text-sm">
                    <span className="font-bold">
                      {(b.vendors?.name ?? "The chef").split(" ")[0]} countered with {symbol}
                      {Number(b.counter_total).toLocaleString()}
                    </span>
                    {b.offer_total != null && (
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        — you offered {symbol}
                        {Number(b.offer_total).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => acceptCounter(b)}
                      className="h-11 flex-1 rounded-full bg-green-700 text-sm font-bold text-white"
                    >
                      Accept {symbol}
                      {Number(b.counter_total).toLocaleString()}
                    </button>
                    <button
                      type="button"
                      onClick={() => cancel(b.id)}
                      className="h-11 flex-1 rounded-full bg-white text-sm font-bold text-zinc-900 transition-colors hover:bg-zinc-100"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
