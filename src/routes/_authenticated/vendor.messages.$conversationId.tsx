import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ChatThread } from "@/components/naija/ChatThread";
import { useMyRole } from "@/hooks/useMyRole";
import { RoleShell } from "@/components/naija/RoleShell";
import { ArrowLeft, Info, MoreHorizontal, Trash } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/_authenticated/vendor/messages/$conversationId")({
  component: VendorConversation,
});

function VendorConversation() {
  const { conversationId } = Route.useParams();
  const { data: role, isLoading: roleLoading } = useMyRole();

  const { data, isLoading } = useQuery({
    queryKey: ["vendor-conversation", conversationId],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return null;
      const { data: convo } = await supabase
        .from("conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle();
      if (!convo) return null;

      const { data: profile } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .eq("id", convo.customer_id)
        .maybeSingle();

      if (profile) {
        (convo as any).customer = profile;
      }

      return { me: uid, conversation: convo };
    },
  });

  const cust = (data?.conversation as any)?.customer;
  const name = cust?.full_name || "Customer";

  if (!roleLoading && role !== "vendor") return <Navigate to="/" replace />;

  return (
    // Framed by the vendor's shell so the desktop top-nav stays visible; on
    // desktop the chat sits below the header (lg:top-14). Stays full-screen on
    // mobile so ChatThread's flex-1 scroller keeps real height and avoids iOS
    // Safari keyboard bounce.
    <RoleShell hideBottomNav containerClassName="min-h-0">
      <div className="fixed inset-0 z-40 flex w-full flex-col bg-background lg:top-14 lg:z-20">
      {/* Header */}
      <div className="shrink-0 relative z-10 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] bg-card shadow-card flex items-center gap-2">
        <Link
          to="/vendor/messages"
          className="grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-muted shrink-0"
          aria-label="Back"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="h-10 w-10 rounded-full overflow-hidden bg-muted shrink-0">
          {cust?.avatar_url ? (
            <img src={cust.avatar_url} alt={name} className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full grid place-items-center bg-[var(--brand-clay)] text-white font-display font-bold">
              {name.charAt(0).toUpperCase()}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-semibold text-[15px] truncate leading-tight text-foreground">
            {name}
          </h1>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground leading-tight">
            Customer
          </div>
        </div>
        <Link
          to="/vendor/messages"
          className="grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-muted"
          aria-label="Info"
        >
          <Info className="h-5 w-5" />
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-muted"
              aria-label="More"
            >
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
              Clear chat history
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Body — flex-1 ensures ChatThread's own flex-1 scroller works */}
      {isLoading || !data?.conversation ? (
        <div className="flex-1 grid place-items-center text-muted-foreground text-sm">
          {isLoading ? "Opening chat…" : "Conversation not found."}
        </div>
      ) : (
        <ChatThread
          conversationId={data.conversation.id}
          meId={data.me}
          otherName={name}
          otherAvatar={cust?.avatar_url ?? null}
          unreadField="vendor_unread"
          isVendor={true}
        />
      )}
      </div>
    </RoleShell>
  );
}
