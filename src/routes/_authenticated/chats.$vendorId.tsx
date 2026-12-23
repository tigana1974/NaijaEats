import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CustomerShell } from "@/components/naija/CustomerShell";
import { ChatsPane, VENDOR_KIND } from "@/components/naija/ChatsPane";
import { ChatThread } from "@/components/naija/ChatThread";
import { ArrowLeft, Info, MoreHorizontal, Trash } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/_authenticated/chats/$vendorId")({
  component: ChatPage,
});

function ChatPage() {
  const { vendorId } = Route.useParams();

  const { data, isLoading } = useQuery({
    queryKey: ["conversation", "with-vendor", vendorId],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return null;
      const { data: vendor } = await supabase
        .from("vendors")
        .select("id, name, logo_url, cover_image_url, slug, type, city")
        .eq("id", vendorId)
        .maybeSingle();
      if (!vendor) return null;
      const { data: existing } = await supabase
        .from("conversations")
        .select("*")
        .eq("customer_id", uid)
        .eq("vendor_id", vendorId)
        .maybeSingle();
      let convo = existing;
      if (!convo) {
        const { data: created } = await supabase
          .from("conversations")
          .insert({ customer_id: uid, vendor_id: vendorId })
          .select("*")
          .single();
        convo = created;
      }
      return { me: uid, vendor, conversation: convo };
    },
  });

  return (
    <CustomerShell hideBottomNav>
      {/* Desktop: the conversation list stays open beside the thread. */}
      <div className="fixed inset-0 z-20 flex bg-background lg:left-60 lg:top-16">
        <div className="hidden w-[400px] shrink-0 overflow-y-auto p-6 lg:block">
          <ChatsPane activeVendorId={vendorId} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden lg:my-6 lg:mr-6 lg:rounded-3xl lg:bg-card lg:shadow-card">
        {/* WhatsApp-style header */}
        <div className="relative z-10 flex items-center gap-2 bg-card px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] shadow-card lg:px-5">
          <Link
            to="/chats"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-muted lg:hidden"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-muted">
            {data?.vendor && (data.vendor.logo_url || data.vendor.cover_image_url) ? (
              <img
                src={data.vendor.logo_url ?? data.vendor.cover_image_url ?? ""}
                alt={data.vendor.name ?? "Chef"}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full bg-[var(--gradient-warm)]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold leading-tight tracking-normal text-foreground">
              {data?.vendor?.name ?? "Chef"}
            </h1>
            <div className="mt-0.5 truncate text-[13px] leading-tight text-muted-foreground">
              {[VENDOR_KIND[data?.vendor?.type ?? ""], data?.vendor?.city].filter(Boolean).join(", ")}
            </div>
          </div>
          {data?.vendor?.slug && (
            <Link
              to="/vendor/$slug"
              params={{ slug: data.vendor.slug }}
              className="grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-muted"
              aria-label="View menu"
            >
              <Info className="h-5 w-5" />
            </Link>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-muted" aria-label="More">
                <MoreHorizontal className="h-5 w-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={async () => {
                  if (confirm("Are you sure you want to clear this chat history?")) {
                    if (data?.conversation?.id) {
                      await supabase.from("messages").delete().eq("conversation_id", data.conversation.id);
                    }
                  }
                }}
                className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
              >
                <Trash className="mr-2 h-4 w-4" />
                Clear Chat History
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {isLoading || !data?.conversation ? (
          <div className="flex-1 grid place-items-center text-muted-foreground text-sm">
            {isLoading ? "Opening chat…" : "We couldn't find this chef."}
          </div>
        ) : (
          <ChatThread
            conversationId={data.conversation.id}
            meId={data.me}
            otherName={data.vendor.name}
            otherAvatar={data.vendor.logo_url ?? data.vendor.cover_image_url ?? null}
            unreadField="customer_unread"
            isVendor={false}
          />
        )}
        </div>
      </div>
    </CustomerShell>
  );
}
