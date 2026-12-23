import { createFileRoute } from "@tanstack/react-router";
import { CustomerShell } from "@/components/naija/CustomerShell";
import { ChatsPane } from "@/components/naija/ChatsPane";
import { PiChatCircleDotsDuotone } from "@/components/icons";

export const Route = createFileRoute("/_authenticated/chats/")({
  component: ChatsList,
});

function ChatsList() {
  return (
    <CustomerShell containerClassName="mx-auto w-full max-w-2xl px-4 pb-36 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6 lg:max-w-none lg:p-0">
      {/* Desktop: list beside an empty conversation, matching an open chat. */}
      <div className="lg:fixed lg:inset-0 lg:left-60 lg:top-16 lg:flex">
        <div className="lg:w-[400px] lg:shrink-0 lg:overflow-y-auto lg:p-6">
          <ChatsPane />
        </div>
        <div className="hidden flex-1 place-items-center py-6 pr-6 lg:grid">
          <div className="grid h-full w-full place-items-center rounded-3xl bg-card text-center shadow-card">
            <div>
              <PiChatCircleDotsDuotone className="mx-auto h-12 w-12 text-[var(--brand-clay)]" />
              <p className="mt-4 font-display text-xl font-bold">Pick a conversation</p>
              <p className="mt-1 text-sm text-muted-foreground">It will open right here.</p>
            </div>
          </div>
        </div>
      </div>
    </CustomerShell>
  );
}
