import { supabase } from "@/integrations/supabase/client";
import { standardDeliveryFee } from "@/lib/delivery";

export type MealId = "breakfast" | "lunch" | "dinner";

export type PickedItem = {
  id: string;
  name: string;
  sub: string; // vendor label / description
  price: number;
  imageUrl: string | null;
  currency: string;
  vendorName: string;
  vendorSlug: string;
};

/** Keyed by `slotKey(day, meal)`. */
export type PlanState = Record<string, PickedItem[]>;

/** When each meal is delivered, and the latest hour (24h) it can be booked for today. */
export const MEAL_HOURS: Record<MealId, { deliver: number; cutoff: number }> = {
  breakfast: { deliver: 7, cutoff: 11 },
  lunch: { deliver: 13, cutoff: 16 },
  dinner: { deliver: 19, cutoff: 22 },
};

export const slotKey = (day: Date, meal: MealId) => `${day.toDateString()}::${meal}`;

function slotAt(key: string, hour: "deliver" | "cutoff"): Date {
  const [day, meal] = key.split("::");
  const at = new Date(day);
  at.setHours(MEAL_HOURS[meal as MealId]?.[hour] ?? 0, 0, 0, 0);
  return at;
}

const isSlotOpen = (key: string, now = new Date()) => slotAt(key, "cutoff") > now;

/** Drop meals whose booking window has passed, so they are never charged for. */
export function openSlots(plan: PlanState): PlanState {
  return Object.fromEntries(Object.entries(plan).filter(([key]) => isSlotOpen(key)));
}

export type PlanOrder = {
  key: string;
  slot: string;
  meal: MealId;
  /** Null once the usual delivery time has passed today: send it as soon as possible. */
  scheduledFor: string | null;
  vendor: any;
  items: { id: string; name: string; price: number }[];
  currency: string;
  subtotal: number;
  deliveryFee: number;
  /** Why this order can't be placed, if it can't. */
  issue: string | null;
};

export type PlanQuote = {
  orders: PlanOrder[];
  /** Planned dishes that are no longer sold. */
  unavailable: { slot: string; id: string; name: string }[];
  mixedCurrencies: boolean;
  currency: string;
  subtotal: number;
  delivery: number;
  total: number;
};

export const money = (amount: number, currency: string) =>
  `${currency === "GBP" ? "£" : "₦"}${amount.toLocaleString()}`;

/**
 * Turn the plan into the orders it will create, one per vendor per meal, using
 * the vendors' current prices because those are what the server charges.
 */
export async function quotePlan(plan: PlanState): Promise<PlanQuote> {
  const ids = [...new Set(Object.values(plan).flatMap((list) => list.map((i) => i.id)))];
  const { data, error } = await supabase
    .from("menu_items")
    .select("id, name, price, is_available, vendor_id, vendors!inner(*)")
    .in("id", ids);
  if (error) throw error;
  const live = new Map((data ?? []).map((row: any) => [row.id, row]));

  const now = new Date();
  const orders = new Map<string, PlanOrder>();
  const unavailable: PlanQuote["unavailable"] = [];

  for (const [slot, list] of Object.entries(plan)) {
    for (const picked of list) {
      const row = live.get(picked.id);
      if (!row?.is_available || row.vendors.status !== "approved") {
        unavailable.push({ slot, id: picked.id, name: picked.name });
        continue;
      }
      const key = `${slot}::${row.vendor_id}`;
      let order = orders.get(key);
      if (!order) {
        const at = slotAt(slot, "deliver");
        const currency = row.vendors.currency;
        order = {
          key,
          slot,
          meal: slot.split("::")[1] as MealId,
          scheduledFor: at > now ? at.toISOString() : null,
          vendor: row.vendors,
          items: [],
          currency,
          subtotal: 0,
          deliveryFee: row.vendors.offers_free_delivery ? 0 : standardDeliveryFee(currency),
          issue: null,
        };
        orders.set(key, order);
      }
      const price = Number(row.price);
      order.items.push({ id: row.id, name: row.name, price });
      order.subtotal += price;
    }
  }

  const list = [...orders.values()].sort(
    (a, b) => slotAt(a.slot, "deliver").getTime() - slotAt(b.slot, "deliver").getTime(),
  );
  for (const order of list) {
    const minimum = Number(order.vendor.min_order ?? 0);
    if (!isSlotOpen(order.slot, now)) {
      order.issue = "This meal has closed for today.";
    } else if (order.subtotal < minimum) {
      order.issue = `Add ${money(minimum - order.subtotal, order.currency)} more. The minimum here is ${money(minimum, order.currency)}.`;
    }
  }

  const subtotal = list.reduce((sum, o) => sum + o.subtotal, 0);
  const delivery = list.reduce((sum, o) => sum + o.deliveryFee, 0);
  return {
    orders: list,
    unavailable,
    mixedCurrencies: new Set(list.map((o) => o.currency)).size > 1,
    currency: list[0]?.currency ?? "NGN",
    subtotal,
    delivery,
    total: subtotal + delivery,
  };
}

/** Create one order on the server. It still has to be paid for. */
export async function createPlanOrder(order: PlanOrder, address: string): Promise<string> {
  const { data, error } = await supabase.rpc("create_order", {
    p_vendor_id: order.vendor.id,
    p_items: order.items.map((i) => ({ menu_item_id: i.id, quantity: 1 })),
    p_delivery_address: address,
    p_customer_note: `Meal plan, ${order.meal}`,
    p_scheduled_for: order.scheduledFor ?? undefined,
    // The server works out who pays this: the customer, or a free-delivery vendor.
    p_calculated_delivery_fee: standardDeliveryFee(order.currency),
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Could not create the order for ${order.vendor.name}`);
  return data;
}
