import type { ReactNode } from "react";

export const container = "mx-auto max-w-[1180px] px-4 md:px-6";

export const primaryButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#171417] px-7 text-[15px] font-semibold tracking-tight text-white transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-[0.98]";

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#c23a20]">
      {children}
    </p>
  );
}

/** Section title whose lines rise into place on scroll (see useLandingMotion). */
export function Title({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h2
      data-reveal
      className={`mt-3 text-balance font-display text-[32px] font-semibold leading-[1.12] tracking-[-0.03em] md:text-[42px] ${className}`}
    >
      {children}
    </h2>
  );
}

/** Soft square that carries an icon at the top of a card. */
export function IconTile({ children }: { children: ReactNode }) {
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#e34a2f]/10 text-[#c23a20]">
      {children}
    </span>
  );
}
