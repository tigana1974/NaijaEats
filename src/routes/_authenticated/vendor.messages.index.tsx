import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/naija/AppShell";
import { useMyRole } from "@/hooks/useMyRole";
import { useVendorStore } from "@/hooks/useVendorStore";
import { Search, X } from "@/components/icons";
import { PiChatCircleDotsDuotone, PiUserCircleDuotone, PiMicrophoneDuotone, PiReceiptDuotone, PiImageDuotone, PiPaperclipDuotone } from "@/components/icons";
import { messagePreview, type PreviewIcon } from "@/lib/chatPreview";

export const Route = createFileRoute("/_authenticated/vendor/messages/")({
  component: VendorInbox,
});

function timeLabel(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function VendorInbox() {
  const { data: role, isLoading: roleLoading } = useMyRole();
  const { activeShopId } = useVendorStore();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "unread">("all");

  const { data, refetch } = useQuery({
    queryKey: ["conversations", "vendor", activeShopId],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return [];

      let query = supabase.from("vendors").select("id, name").eq("owner_id", uid);
      if (activeShopId && activeShopId !== "ALL") query = query.eq("id", activeShopId);

      const { data: vendors } = await query;
      if (!vendors || vendors.length === 0) return [];
      const vendorIds = vendors.map(v => v.id);
      
      const { data: convos } = await supabase
        .from("conversations")
        .select("*, vendor:vendors(id, name)")
        .in("vendor_id", vendorIds)
        .order("last_message_at", { ascending: false, nullsFirst: false });
        
      const validConvos = convos ?? [];
      
      // Fetch customer profiles manually since conversations->profiles has no direct FK
      const customerIds = Array.from(new Set(validConvos.map(c => c.customer_id)));
      let profileMap: Record<string, any> = {};
      if (customerIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url")
          .in("id", customerIds);
        profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));
      }

      // Attach how many shops the vendor owns so the row can decide whether
      // to show a "sent to <shop>" badge (only useful in multi-shop setups).
      return validConvos.map((c) => ({ 
        ...c, 
        customer: profileMap[c.customer_id] || null,
        __shopCount: vendors.length 
      }));
    },
  });

  useEffect(() => {
    // Two subscriptions: conversations covers new threads + trigger-driven
    // last_message updates; messages covers the "vendor is on this page when
    // a new message lands" case so unread counters bump immediately.
    const ch = supabase
      .channel("conversations-vendor")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, () => refetch())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => refetch())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [refetch]);

  const list = data ?? [];
  const totalUnread = list.reduce((n, c: any) => n + (c.vendor_unread ?? 0), 0);

  const filtered = useMemo(() => {
    let out = list as any[];
    if (tab === "unread") out = out.filter((c) => (c.vendor_unread ?? 0) > 0);
    const q = query.trim().toLowerCase();
    if (q) {
      out = out.filter((c) => {
        const cust = c.customer;
        return (
          (cust?.full_name ?? "").toLowerCase().includes(q) ||
          (c.last_message ?? "").toLowerCase().includes(q)
        );
      });
    }
    return out;
  }, [list, tab, query]);

  if (!roleLoading && role !== "vendor") return <Navigate to="/" replace />;

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-4 pb-32 pt-6 lg:pt-8">
        <h1 className="font-display text-[28px] font-bold leading-tight sm:text-3xl">Messages</h1>

        <div className="relative mt-5">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages"
            aria-label="Search messages"
            className="h-12 w-full rounded-full bg-card pl-11 pr-11 text-base shadow-card outline-none transition-shadow focus:ring-2 focus:ring-[var(--brand-clay)]/35 sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-muted hover:bg-foreground/10"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          {(["all", "unread"] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition-colors ${
                tab === t
                  ? "bg-[#171714] text-white"
                  : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "all" ? "All" : "Unread"}
              {t === "unread" && totalUnread > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--brand-clay)] px-1.5 text-[11px] tabular-nums text-white">
                  {totalUnread}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-3xl bg-card p-2 shadow-card">
          {filtered.length === 0 ? (
            <EmptyState hasQuery={!!query || tab === "unread"} />
          ) : (
            <ul>
              {filtered.map((c: any) => (
                <ChatRow key={c.id} convo={c} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}

function ChatRow({ convo }: { convo: any }) {
  const cust = convo.customer;
  const shop = convo.vendor;
  const name = cust?.full_name || "Customer";
  const unread = convo.vendor_unread ?? 0;
  const initial = name.charAt(0).toUpperCase();
  const showShopBadge = (convo.__shopCount ?? 1) > 1 && shop?.name;
  const preview = messagePreview(convo.last_message, false);
  return (
    <li>
      <Link
        to="/vendor/messages/$conversationId"
        params={{ conversationId: convo.id }}
        className="flex items-center gap-3.5 rounded-2xl p-3 transition-colors hover:bg-muted/70"
      >
        <div className="relative shrink-0">
          <div className="h-14 w-14 overflow-hidden rounded-full bg-muted">
            {cust?.avatar_url ? (
              <img src={cust.avatar_url} alt={name} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full grid place-items-center bg-[var(--brand-clay)] text-white font-display font-bold text-lg">
                {initial}
              </div>
            )}
          </div>
          {unread > 0 && (
            <span className="absolute -bottom-0.5 -right-0.5 grid h-5 min-w-[1.25rem] px-1 place-items-center rounded-full bg-[var(--brand-clay)] text-white text-[10px] font-bold ring-2 ring-card">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`truncate text-[15px] ${unread > 0 ? "font-extrabold" : "font-bold"}`}>
              {name}
            </span>
            {showShopBadge && (
              <span className="inline-flex items-center gap-1 text-muted-foreground text-[12px]">
                <PiUserCircleDuotone className="h-3 w-3" />
                to {shop.name}
              </span>
            )}
            <span className={`ml-auto shrink-0 text-[12px] tabular-nums ${unread > 0 ? "text-[var(--brand-clay)] font-bold" : "text-muted-foreground"}`}>
              {timeLabel(convo.last_message_at)}
            </span>
          </div>
          <div className={`mt-0.5 flex items-center gap-1.5 text-[13px] ${unread > 0 ? "text-foreground font-semibold" : "text-muted-foreground"}`}>
            <PreviewIconGlyph kind={preview.icon} />
            <span className="truncate">{preview.text}</span>
          </div>
        </div>
      </Link>
    </li>
  );
}

function PreviewIconGlyph({ kind }: { kind: PreviewIcon }) {
  const cls = "h-3.5 w-3.5 shrink-0 opacity-80";
  if (kind === "audio") return <PiMicrophoneDuotone className={cls} />;
  if (kind === "invoice") return <PiReceiptDuotone className={cls} />;
  if (kind === "image") return <PiImageDuotone className={cls} />;
  if (kind === "file") return <PiPaperclipDuotone className={cls} />;
  return null;
}

function EmptyState({ hasQuery }: { hasQuery: boolean }) {
  if (hasQuery) {
    return (
      <div className="rounded-3xl bg-white p-10 text-center shadow-card">
        <PiChatCircleDotsDuotone className="h-10 w-10 mx-auto text-muted-foreground" />
        <p className="mt-3 font-semibold">No chats match</p>
        <p className="text-xs text-muted-foreground mt-1">Try clearing your filter or search.</p>
      </div>
    );
  }
  return (
    <div className="rounded-3xl bg-white p-10 text-center shadow-card">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--brand-clay)]/10 text-[var(--brand-clay)]">
        <PiUserCircleDuotone className="h-8 w-8" />
      </div>
      <p className="mt-3 font-display text-lg font-bold">No customer messages yet</p>
      <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">
        Customers can reach you directly from your shop page.
      </p>
    </div>
  );
}
