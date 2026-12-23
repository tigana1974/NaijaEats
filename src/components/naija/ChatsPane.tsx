import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  PiChatCircleDotsDuotone,
  PiImageDuotone,
  PiMicrophoneDuotone,
  PiPaperclipDuotone,
  PiReceiptDuotone,
  Plus,
  Search,
  X,
} from "@/components/icons";
import { messagePreview, type PreviewIcon } from "@/lib/chatPreview";

export const VENDOR_KIND: Record<string, string> = {
  grocery: "Grocery store",
  chef: "Chef",
  restaurant: "Restaurant",
};

function timeLabel(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  const week = new Date(now);
  week.setDate(now.getDate() - 7);
  if (d > week) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** The customer's conversation list: the Messages page, and the left pane beside an open chat. */
export function ChatsPane({ activeVendorId }: { activeVendorId?: string }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "unread">("all");
  const channelId = useId();

  const { data, refetch, isLoading } = useQuery({
    queryKey: ["conversations", "customer"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return [];
      const { data } = await supabase
        .from("conversations")
        .select("*, vendor:vendors(id, name, slug, logo_url, cover_image_url, type)")
        .eq("customer_id", uid)
        .order("last_message_at", { ascending: false, nullsFirst: false });
      return data ?? [];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel(`conversations-customer${channelId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, () =>
        refetch(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [refetch, channelId]);

  const list = useMemo(() => data ?? [], [data]);
  const totalUnread = list.reduce((n, c: any) => n + (c.customer_unread ?? 0), 0);

  const filtered = useMemo(() => {
    let out = list as any[];
    if (tab === "unread") out = out.filter((c) => (c.customer_unread ?? 0) > 0);
    const q = query.trim().toLowerCase();
    if (q) {
      out = out.filter((c) => {
        const v = c.vendor;
        return (
          (v?.name ?? "").toLowerCase().includes(q) ||
          (c.last_message ?? "").toLowerCase().includes(q)
        );
      });
    }
    return out;
  }, [list, tab, query]);

  return (
    <div>
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold leading-tight sm:text-3xl">Messages</h1>
        <Link
          to="/discover"
          aria-label="Find a chef to message"
          className="grid h-11 w-11 place-items-center rounded-full bg-[var(--brand-clay)] text-white transition-opacity hover:opacity-90"
        >
          <Plus className="h-5 w-5" />
        </Link>
      </header>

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
        {isLoading ? (
          <ul aria-label="Loading messages">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex animate-pulse items-center gap-3.5 p-3">
                <span className="h-14 w-14 rounded-full bg-muted" />
                <span className="flex-1 space-y-2.5">
                  <span className="block h-3 w-2/5 rounded-full bg-muted" />
                  <span className="block h-3 w-4/5 rounded-full bg-muted" />
                </span>
              </li>
            ))}
          </ul>
        ) : filtered.length === 0 ? (
          <EmptyState filtered={!!query || tab === "unread"} />
        ) : (
          <ul>
            {filtered.map((c: any) => (
              <ChatRow key={c.id} convo={c} active={c.vendor_id === activeVendorId} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ChatRow({ convo, active }: { convo: any; active: boolean }) {
  const v = convo.vendor;
  const unread = convo.customer_unread ?? 0;
  const preview = messagePreview(convo.last_message, false);
  const photo = v?.logo_url ?? v?.cover_image_url;

  return (
    <li>
      <Link
        to="/chats/$vendorId"
        params={{ vendorId: v?.id ?? "" }}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3.5 rounded-2xl p-3 transition-colors ${
          active ? "bg-[var(--brand-clay)]/[0.08]" : "hover:bg-muted/70"
        }`}
      >
        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--brand-clay)] font-display text-lg font-bold text-white">
          {photo ? (
            <img src={photo} alt="" className="h-full w-full object-cover" />
          ) : (
            (v?.name ?? "C").charAt(0).toUpperCase()
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[15px] font-bold">{v?.name ?? "Chef"}</span>
            <span
              className={`shrink-0 text-xs tabular-nums ${unread > 0 ? "font-bold text-[var(--brand-clay-dark)] dark:text-[#ff8f8a]" : "text-muted-foreground"}`}
            >
              {timeLabel(convo.last_message_at)}
            </span>
          </span>
          <span className="mt-1 flex items-center gap-2">
            <span
              className={`flex min-w-0 flex-1 items-center gap-1.5 text-[13px] ${unread > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}`}
            >
              <PreviewIconGlyph kind={preview.icon} />
              <span className="truncate">{preview.text}</span>
            </span>
            {unread > 0 && (
              <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--brand-clay)] px-1.5 text-[11px] font-bold tabular-nums text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

function PreviewIconGlyph({ kind }: { kind: PreviewIcon }) {
  const cls = "h-4 w-4 shrink-0";
  if (kind === "audio") return <PiMicrophoneDuotone className={cls} />;
  if (kind === "invoice") return <PiReceiptDuotone className={cls} />;
  if (kind === "image") return <PiImageDuotone className={cls} />;
  if (kind === "file") return <PiPaperclipDuotone className={cls} />;
  return null;
}

function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="px-6 py-14 text-center">
      <PiChatCircleDotsDuotone className="mx-auto h-11 w-11 text-[var(--brand-clay)]" />
      <p className="mt-4 font-display text-lg font-bold">
        {filtered ? "Nothing matches" : "No messages yet"}
      </p>
      <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-muted-foreground">
        {filtered
          ? "Try another search, or go back to all messages."
          : "Message a chef, restaurant or grocery store and the chat will show up here."}
      </p>
      {!filtered && (
        <Link
          to="/discover"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#171714] px-6 text-sm font-bold text-white transition-colors hover:bg-black"
        >
          Find a chef
        </Link>
      )}
    </div>
  );
}
