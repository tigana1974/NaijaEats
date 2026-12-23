import { useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/** A small count that rolls up when it grows and down when it shrinks. */
export function RollingNumber({ value, max = 99 }: { value: number; max?: number }) {
  const previous = useRef(value);
  const settled = useRef(value);
  const reduced = useReducedMotion();
  if (settled.current !== value) {
    previous.current = settled.current;
    settled.current = value;
  }
  const dir = value >= previous.current ? 1 : -1;
  if (reduced) return <>{value > max ? `${max}+` : value}</>;

  return (
    <span className="relative inline-flex overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.span
          key={value}
          custom={dir}
          variants={{
            enter: (d: number) => ({ y: `${d * 90}%`, opacity: 0 }),
            rest: { y: "0%", opacity: 1 },
            leave: (d: number) => ({ y: `${d * -90}%`, opacity: 0 }),
          }}
          initial="enter"
          animate="rest"
          exit="leave"
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        >
          {value > max ? `${max}+` : value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
