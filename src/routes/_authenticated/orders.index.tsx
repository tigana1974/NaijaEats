import { CalendarClock } from "@/components/icons";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ShoppingBag, ChevronRight, Clock3, PackageCheck, XCircle } from "@/components/icons";
import { supabase } from "@/integrations/supabase/client";
import { CustomerShell } from "@/components/naija/CustomerShell";

const STATUS_LABEL: Record<string, string> = {
  pending: "Waiting for vendor",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  picked_up: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const Route = createFileRoute("/_authenticated/orders/")({
  component: OrdersPage,
});

const statusTone: Record<string, string> = {
  pending: "bg-amber-50 text-amber-900",
  accepted: "bg-amber-50 text-amber-900",
  preparing: "bg-amber-50 text-amber-900",
  ready: "bg-amber-50 text-amber-900",
  picked_up: "bg-blue-50 text-blue-900",
  delivered: "bg-emerald-50 text-emerald-900",
  cancelled: "bg-zinc-100 text-zinc-600",
};

const paymentTone: Record<string, string> = {
  unpaid: "bg-red-50 text-red-700",
  paid: "bg-emerald-50 text-emerald-700",
  refunded: "bg-zinc-100 text-zinc-600",
  failed: "bg-red-50 text-red-700",
};

const fmt = (n: number, currency = "NGN") =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 0 }).format(
    n,
  );

function OrdersPage() {
  const { user } = Route.useRouteContext();
  const [filter, setFilter] = useState<"all" | "active" | "delivered" | "cancelled">("all");
  const { data: orders, isLoading } = useQuery({
    queryKey: ["my-orders", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("orders")
        .select(
          "id, status, payment_status, total, currency, created_at, scheduled_for, vendor:vendors(name, logo_url)",
        )
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const activeStatuses = ["pending", "accepted", "preparing", "ready", "picked_up"];
  const filteredOrders = (orders ?? []).filter((order: any) => {
    if (filter === "active") return activeStatuses.includes(order.status);
    if (filter === "delivered") return order.status === "delivered";
    if (filter === "cancelled") return order.status === "cancelled";
    return true;
  });
  const activeCount = (orders ?? []).filter((order: any) =>
    activeStatuses.includes(order.status),
  ).length;
  const deliveredCount = (orders ?? []).filter((order: any) => order.status === "delivered").length;

  return (
    <CustomerShell
      containerClassName="mx-auto w-full max-w-5xl px-4 pb-36 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pb-16 lg:pt-8"
    >
      <div>
        <h1 className="font-display text-[28px] font-bold leading-tight sm:text-4xl">Orders</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {activeCount > 0
            ? `${activeCount} on the go, ${deliveredCount} delivered`
            : "Everything you have ordered, in one place."}
        </p>

        <div className="scrollbar-hide -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
          {(
            [
              ["all", "All orders", ShoppingBag],
              ["active", "Active", Clock3],
              ["delivered", "Delivered", PackageCheck],
              ["cancelled", "Cancelled", XCircle],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${
                filter === id
                  ? "bg-[#171714] text-white"
                  : "bg-card text-muted-foreground shadow-card hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <div className="mt-2">
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-3xl bg-foreground/[0.06]" />
              ))}
            </div>
          ) : filteredOrders.length > 0 ? (
            <ul className="grid gap-4 md:grid-cols-2">
              {filteredOrders.map((o: any) => (
                <li key={o.id} className="min-w-0">
                  <Link
                    to="/orders/$orderId"
                    params={{ orderId: o.id }}
                    className="group flex min-h-28 items-center gap-4 rounded-3xl bg-card p-4 shadow-card transition-shadow duration-300 hover:shadow-float"
                  >
                    <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-muted">
                      {o.vendor?.logo_url ? (
                        <img
                          src={o.vendor.logo_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ShoppingBag className="h-5 w-5 text-zinc-500" />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-[15px] font-bold">
                        {o.vendor?.name ?? "Order"}
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5">
                        {o.scheduled_for ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[var(--brand-clay)]">
                            <CalendarClock className="h-3.5 w-3.5" /> Scheduled: {new Date(o.scheduled_for).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                          </span>
                        ) : (
                          <>{new Date(o.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</>
                        )}
                        {" · #"}
                        {o.id.slice(0, 6).toUpperCase()}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone[o.status] ?? "bg-zinc-100 text-zinc-600"}`}
                        >
                          {STATUS_LABEL[o.status] ?? o.status.replace(/_/g, " ")}
                        </span>
                        {o.payment_status && o.payment_status !== "paid" && (
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paymentTone[o.payment_status] ?? "bg-zinc-100 text-zinc-600"}`}
                          >
                            {o.payment_status === "unpaid" ? "Not paid" : o.payment_status.replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-sm font-bold tabular-nums">
                      {fmt(Number(o.total), o.currency)}
                    </div>
                    <ChevronRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-zinc-700" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-3xl bg-card p-10 text-center shadow-card">
              <ShoppingBag className="mx-auto h-10 w-10 text-zinc-400" />
              <h2 className="mt-3 font-display text-xl">
                {filter === "all" ? "No orders yet" : `No ${filter} orders`}
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                {filter === "all"
                  ? "Discover vendors and place your first order."
                  : "Try another order filter."}
              </p>
              <Link
                to="/discover"
                className="mt-4 inline-block rounded-full bg-[#171714] px-5 py-2.5 text-sm font-semibold text-white hover:bg-black"
              >
                Browse vendors
              </Link>
            </div>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}
