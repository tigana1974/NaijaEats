import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./env";

/** Rolls a figure to its new value when it changes; never on first render. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = ref.current;
    if (!el || shown.current === value) return;
    let cancelled = false;
    let stop = () => {};
    const settle = () => {
      shown.current = value;
      el.textContent = formatRef.current(value);
    };
    if (prefersReducedMotion()) return settle();

    void import("animejs").then(({ animate }) => {
      if (cancelled) return;
      const state = { n: shown.current };
      const run = animate(state, {
        n: value,
        duration: 700,
        ease: "outExpo",
        onUpdate: () => {
          shown.current = state.n;
          el.textContent = formatRef.current(Math.round(state.n));
        },
        onComplete: settle,
      });
      stop = () => run.pause();
    }, settle);
    return () => {
      cancelled = true;
      stop();
    };
  }, [value]);

  // React only ever writes the first value; the effect owns the text after that.
  const initial = useRef(format(value));
  return (
    <>
      <span ref={ref} aria-hidden="true" className="tabular-nums" suppressHydrationWarning>
        {initial.current}
      </span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
