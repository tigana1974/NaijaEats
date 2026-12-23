import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CELEBRATE_EVENT, type Celebration } from "./celebrate";

/** Plays the order-paid animation (Lottie) over whatever page comes next. */
export function CelebrationHost() {
  const [current, setCurrent] = useState<Celebration | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const show = (e: Event) => setCurrent((e as CustomEvent<Celebration>).detail);
    window.addEventListener(CELEBRATE_EVENT, show);
    return () => window.removeEventListener(CELEBRATE_EVENT, show);
  }, []);

  useEffect(() => {
    if (!current) return;
    const close = () => setCurrent(null);
    const timer = window.setTimeout(close, 2800);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [current]);

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key="celebration"
          role="status"
          onClick={() => setCurrent(null)}
          className="fixed inset-0 z-[90] grid cursor-pointer place-items-center bg-[#f6f4ee]/95 px-6 text-center text-[#171714]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          transition={{ duration: 0.25 }}
        >
          <div>
            <Animation still={!!reduced} />
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
            >
              <p className="font-display text-3xl font-semibold tracking-tight">{current.title}</p>
              {current.body && <p className="mt-2 text-sm text-black/60">{current.body}</p>}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Animation({ still }: { still: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    let destroy = () => {};
    void Promise.all([
      import("lottie-web/build/player/lottie_light"),
      import("./celebration-animation"),
    ]).then(([{ default: lottie }, { celebrationAnimation }]) => {
      if (cancelled || !ref.current) return;
      const player = lottie.loadAnimation({
        container: ref.current,
        renderer: "svg",
        loop: false,
        autoplay: !still,
        animationData: structuredClone(celebrationAnimation),
      });
      if (still) player.goToAndStop(60, true);
      destroy = () => player.destroy();
    });
    return () => {
      cancelled = true;
      destroy();
    };
  }, [still]);
  return <div ref={ref} aria-hidden="true" className="mx-auto h-60 w-60" />;
}
