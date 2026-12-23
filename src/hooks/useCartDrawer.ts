import { useSyncExternalStore } from "react";

/**
 * Open state for the desktop cart drawer. A tiny external store rather than a
 * context, so any page (including ones outside the customer shell) can open it.
 */
let isOpen = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (isOpen === next) return;
  isOpen = next;
  listeners.forEach((listener) => listener());
}

export const openCartDrawer = () => set(true);
export const closeCartDrawer = () => set(false);

export function useCartDrawerOpen() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => isOpen,
    () => false,
  );
}

/** Matches Tailwind's `lg`, where the sidebar layout takes over. */
export const isDesktopViewport = () =>
  typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
