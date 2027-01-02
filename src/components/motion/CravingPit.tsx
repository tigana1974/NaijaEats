import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./env";

const STEP = 1000 / 60;

/**
 * Cravings that drop into a pile and scatter from a fast mouse (Matter.js).
 * They stay real buttons: before the physics loads, or with reduced motion,
 * this is an ordinary wrapped row.
 */
export function CravingPit({
  cravings,
  onPick,
}: {
  cravings: string[];
  onPick: (craving: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      rootMargin: "-80px",
    });
    io.observe(host.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const box = host.current;
    if (!near || !box || prefersReducedMotion()) return;
    let cancelled = false;
    let cleanup = () => {};

    void import("matter-js").then(({ default: Matter }) => {
      if (cancelled) return;
      const { Bodies, Body, Composite, Engine, Sleeping } = Matter;
      const pills = Array.from(box.children) as HTMLElement[];
      const width = box.clientWidth;
      const sizes = pills.map((pill) => ({ w: pill.offsetWidth, h: pill.offsetHeight }));
      const area = sizes.reduce((sum, { w, h }) => sum + w * h, 0);
      const height = Math.max(box.clientHeight, Math.min(340, Math.ceil((area / width) * 2.6)));

      const engine = Engine.create({ gravity: { x: 0, y: 1 }, enableSleeping: true });
      const wall = { isStatic: true, friction: 0.4 };
      const bodies = sizes.map(({ w, h }, i) =>
        Bodies.rectangle(w / 2 + ((i * 137) % Math.max(1, width - w)), -24 - i * 26, w, h, {
          chamfer: { radius: h / 2 - 1 },
          restitution: 0.28,
          friction: 0.35,
          frictionAir: 0.018,
          angle: ((i % 5) - 2) * 0.07,
        }),
      );
      // Hard to turn, so labels stay readable instead of landing on end.
      bodies.forEach((body) => Body.setInertia(body, body.inertia * 8));
      Composite.add(engine.world, [
        Bodies.rectangle(width / 2, height + 30, width * 2, 60, wall),
        Bodies.rectangle(-30, 0, 60, 4000, wall),
        Bodies.rectangle(width + 30, 0, 60, 4000, wall),
        ...bodies,
      ]);

      Object.assign(box.style, { height: `${height}px`, position: "relative", overflow: "clip" });
      pills.forEach((pill) =>
        Object.assign(pill.style, { position: "absolute", left: "0", top: "0" }),
      );
      const draw = () =>
        bodies.forEach(({ position, angle }, i) => {
          pills[i].style.transform =
            `translate(${position.x - sizes[i].w / 2}px, ${position.y - sizes[i].h / 2}px) rotate(${angle}rad)`;
        });

      let frame = 0;
      let visible = true;
      let last = 0;
      const loop = (now: number) => {
        // Small fixed steps keep the pile stable on slow frames.
        let owed = Math.min(1000, now - last);
        for (; owed >= STEP; owed -= STEP) Engine.update(engine, STEP);
        last = now - owed;
        draw();
        const moving = visible && bodies.some((body) => !body.isSleeping);
        frame = moving ? requestAnimationFrame(loop) : 0;
      };
      const wake = () => {
        if (frame || !visible) return;
        last = performance.now();
        frame = requestAnimationFrame(loop);
      };

      // Only a fast sweep scatters the pile, so aiming at one never moves it.
      const push = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        if (Math.hypot(event.movementX, event.movementY) < 14) return;
        const rect = box.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        bodies.forEach((body) => {
          if (Math.hypot(body.position.x - x, body.position.y - y) > 90) return;
          Sleeping.set(body, false);
          const vx = Math.max(-7, Math.min(7, event.movementX * 0.25));
          Body.setVelocity(body, { x: vx, y: -5 });
        });
        wake();
      };
      box.addEventListener("pointermove", push, { passive: true });
      const watch = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        wake();
      });
      watch.observe(box);
      // Start mid-fall, so the box is never seen empty.
      for (let i = 0; i < 30; i++) Engine.update(engine, STEP);
      draw();
      wake();

      const reset = () => {
        cancelAnimationFrame(frame);
        box.removeEventListener("pointermove", push);
        watch.disconnect();
        resize.disconnect();
        Engine.clear(engine);
        box.removeAttribute("style");
        pills.forEach((pill) => pill.removeAttribute("style"));
      };
      // A new width would strand pills outside the walls: back to the plain row.
      const resize = new ResizeObserver(() => {
        if (Math.abs(box.clientWidth - width) > 2) reset();
      });
      resize.observe(box);
      cleanup = reset;
    });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [near]);

  return (
    <div ref={host} className="flex flex-wrap justify-center gap-2.5">
      {cravings.map((craving) => (
        <button
          key={craving}
          type="button"
          onClick={() => onPick(craving)}
          className="min-h-11 whitespace-nowrap rounded-full bg-background px-5 text-[14px] font-medium tracking-tight text-white transition-colors duration-150 hover:bg-primary hover:text-primary-foreground"
        >
          {craving}
        </button>
      ))}
    </div>
  );
}
