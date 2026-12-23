import { Link, useRouterState } from "@tanstack/react-router";
import { Sparkles } from "@/components/icons";

/**
 * Small round FAB parked in the bottom-right of the viewport. Opens the Xora
 * (Naija Eats AI) chat page. Auto-hides on Xora's own page and on cart /
 * checkout flows where a floating chip would visually clash with the sticky
 * bottom bar. Phones and tablets only: the desktop sidebar already has Xora.
 */
export function FloatingXoraButton() {
  const path = useRouterState({ select: (s) => s.location.pathname });

  const hidden =
    path === "/xora" ||
    path.startsWith("/cart") ||
    path.startsWith("/wallet/top-up") ||
    path.startsWith("/wallet/send") ||
    path.startsWith("/wallet/request") ||
    path.startsWith("/auth") ||
    path.startsWith("/vendor/") || // vendor-facing routes
    path.startsWith("/rider/") ||
    path.startsWith("/admin/") ||
    path.startsWith("/chats/") ||
    path.startsWith("/orders/");

  if (hidden) return null;

  return (
    <Link
      to="/xora"
      aria-label="Ask Xora — the Naija Eats AI"
      className="group fixed z-30 lg:hidden bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] right-4 sm:bottom-6 sm:right-6"
    >
      <span className="relative flex items-center gap-2 rounded-full h-14 bg-[var(--brand-clay)] px-1.5 text-white shadow-float sm:pr-4 hover:scale-105 active:scale-95 transition-transform duration-200">
        {/* Xora portrait inside a white circle */}
        <span className="relative h-11 w-11 shrink-0 rounded-full overflow-hidden bg-white shadow-inner">
          <img
            src="/xora.jpg"
            alt=""
            className="h-full w-full object-cover object-top scale-[1.15]"
            draggable={false}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
              const fb = e.currentTarget.parentElement?.querySelector(".xora-fab-fallback") as HTMLElement | null;
              if (fb) fb.style.display = "grid";
            }}
          />
          <span className="xora-fab-fallback hidden absolute inset-0 place-items-center font-display font-extrabold text-[var(--brand-clay)] text-lg">
            X
          </span>
        </span>
        {/* Phones get just the portrait, so it never sits over page content. */}
        <span className="hidden pr-1 text-sm font-bold sm:block">Ask Xora</span>
      </span>
    </Link>
  );
}
