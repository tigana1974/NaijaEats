import { useEffect, type RefObject } from "react";
import { prefersReducedMotion } from "./env";

/**
 * Types example searches into an empty input's placeholder (typed.js). It
 * stops on focus so it never competes with the person typing.
 */
export function useTypedPlaceholder(ref: RefObject<HTMLInputElement | null>, examples: string[]) {
  const key = examples.join("|");
  useEffect(() => {
    const input = ref.current;
    if (!input || prefersReducedMotion()) return;
    const resting = input.placeholder;
    let cancelled = false;
    let typed: { destroy: () => void } | undefined;

    const stop = () => {
      cancelled = true;
      typed?.destroy();
      typed = undefined;
      input.placeholder = resting;
    };

    void import("typed.js").then(({ default: Typed }) => {
      if (cancelled || document.activeElement === input) return;
      typed = new Typed(input, {
        strings: key.split("|"),
        attr: "placeholder",
        typeSpeed: 42,
        backSpeed: 18,
        startDelay: 1800,
        backDelay: 2200,
        loop: true,
      });
    });
    input.addEventListener("focus", stop, { once: true });
    return () => {
      input.removeEventListener("focus", stop);
      stop();
    };
  }, [ref, key]);
}
