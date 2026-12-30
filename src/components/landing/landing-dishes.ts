import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Dishes on sale right now from approved vendors, for the landing page. */
export const landingDishesQuery = queryOptions({
  queryKey: ["landing-items"],
  queryFn: async () => {
    const { data } = await supabase
      .from("menu_items")
      .select("id, name, price, currency, image_url, vendors!inner(name, slug, status)")
      .eq("is_available", true)
      .eq("vendors.status", "approved")
      .not("image_url", "is", null)
      .limit(16);
    return data ?? [];
  },
  staleTime: 1000 * 60 * 15,
});

export type LandingDish = Awaited<
  ReturnType<NonNullable<Exclude<typeof landingDishesQuery.queryFn, symbol>>>
>[number];

export const formatPrice = ({ price, currency }: LandingDish) =>
  `${currency === "GBP" ? "£" : "₦"}${Number(price).toLocaleString("en-GB")}`;
