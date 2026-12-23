import { useEffect, useRef } from "react";
import { Delete } from "@/components/icons";

/**
 * Numeric keypad used across the wallet Top-up / Send / Request flows.
 * Keeps the amount as a stringified number so leading zeros never render
 * and single-digit typing feels natural on mobile.
 */
export function WalletKeypad({
  value,
  onChange,
  max = 100000000,
}: {
  value: number;
  onChange: (n: number) => void;
  max?: number;
}) {
  const press = (k: string) => {
    if (k === "back") {
      const next = String(value).slice(0, -1);
      onChange(next ? Number(next) : 0);
      return;
    }
    if (k === "00") {
      const next = value === 0 ? 0 : Number(String(value) + "00");
      if (next <= max) onChange(next);
      return;
    }
    const next = value === 0 ? Number(k) : Number(String(value) + k);
    if (next <= max) onChange(next);
  };

  // With a real keyboard attached, typing works and the on-screen pad goes away.
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (/^[0-9]$/.test(event.key)) pressRef.current(event.key);
      else if (event.key === "Backspace") pressRef.current("back");
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "back"];

  return (
    <>
      <p className="hidden rounded-2xl bg-muted px-4 py-3 text-center text-sm font-medium text-muted-foreground lg:pointer-fine:block">
        Type the amount on your keyboard, or pick one above.
      </p>
      <div className="grid grid-cols-3 gap-3 sm:gap-4 lg:pointer-fine:hidden">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="h-[3.75rem] sm:h-16 rounded-3xl bg-white text-zinc-900 font-display text-xl sm:text-2xl font-semibold hover:bg-zinc-50 active:scale-95 transition-all shadow-card"
          >
            {k === "back" ? <Delete className="h-6 w-6 mx-auto text-zinc-500" /> : k}
          </button>
        ))}
      </div>
    </>
  );
}
