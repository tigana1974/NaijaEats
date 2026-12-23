import { useEffect, useRef, useState } from "react";

/** Read at call time so a mid-session OS change is respected. */
export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * True while the element is near the viewport. Canvas scenes use it twice:
 * to delay downloading their library, and to stop drawing once scrolled away.
 */
export function useNearViewport<T extends Element>(margin = "200px") {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: margin,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return [ref, near] as const;
}

/* The splash covers the landing page on a first visit. The hero entrance waits
   for it to lift, and is skipped entirely when there was no splash to hide it. */
const SPLASH_KEY = "naijaeats.splash.shown";
const SPLASH_EVENT = "naijaeats:splash-exit";
let splashLifted = false;

export function announceSplashExit() {
  splashLifted = true;
  window.dispatchEvent(new Event(SPLASH_EVENT));
}

export function splashIsCovering() {
  return !splashLifted && sessionStorage.getItem(SPLASH_KEY) !== "1";
}

export function onSplashExit(run: () => void) {
  window.addEventListener(SPLASH_EVENT, run, { once: true });
  return () => window.removeEventListener(SPLASH_EVENT, run);
}
