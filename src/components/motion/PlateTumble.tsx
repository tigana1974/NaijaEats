import { useEffect, useRef } from "react";
import { prefersReducedMotion, useNearViewport } from "./env";

const PLATES = ["jollof", "suya", "soups", "swallow", "rice", "grills", "snacks"];

/**
 * Plates that drop into an empty cart and can be picked up and thrown
 * (Matter.js). Only the plates capture touch, so the page still scrolls.
 */
export function PlateTumble({ className = "" }: { className?: string }) {
  const [hostRef, near] = useNearViewport<HTMLDivElement>("0px");
  const plates = useRef<(HTMLImageElement | null)[]>([]);

  useEffect(() => {
    const host = hostRef.current;
    if (!near || !host) return;
    let cancelled = false;
    let cleanup = () => {};

    void import("matter-js").then(({ default: Matter }) => {
      if (cancelled) return;
      const { Engine, Bodies, Body, Composite, Constraint } = Matter;
      const reduced = prefersReducedMotion();
      const engine = Engine.create({ gravity: { x: 0, y: 1, scale: 0.0014 } });
      const w = host.clientWidth;
      const h = host.clientHeight;
      const wall = { isStatic: true, restitution: 0.3 };

      Composite.add(engine.world, [
        Bodies.rectangle(w / 2, h + 50, w * 3, 100, wall),
        Bodies.rectangle(-50, h / 2, 100, h * 6, wall),
        Bodies.rectangle(w + 50, h / 2, 100, h * 6, wall),
      ]);

      const items = plates.current.flatMap((el, i) => {
        if (!el) return [];
        const r = el.offsetWidth / 2;
        const body = Bodies.circle(
          r + ((i * 0.37) % 1) * (w - r * 2),
          reduced ? h - r - (i % 2) * r : -r - i * 70,
          r,
          { restitution: 0.42, friction: 0.35, frictionAir: 0.012, density: 0.002 },
        );
        Body.setAngle(body, i * 0.9);
        return [{ el, body, r }];
      });
      Composite.add(
        engine.world,
        items.map((i) => i.body),
      );

      const draw = () => {
        for (const { el, body, r } of items) {
          el.style.transform = `translate(${body.position.x - r}px, ${body.position.y - r}px) rotate(${body.angle}rad)`;
          el.style.opacity = "1";
        }
      };
      // With reduced motion the plates are already settled when they appear.
      if (reduced) for (let i = 0; i < 240; i++) Engine.update(engine, 1000 / 60);

      let frame = 0;
      let last = performance.now();
      let spare = 0;
      const loop = (now: number) => {
        // Fixed steps keep the physics identical on 60 Hz and 120 Hz screens.
        spare = Math.min(spare + now - last, 50);
        last = now;
        for (; spare >= 1000 / 60; spare -= 1000 / 60) Engine.update(engine, 1000 / 60);
        draw();
        frame = requestAnimationFrame(loop);
      };
      frame = requestAnimationFrame(loop);

      const off: (() => void)[] = [];
      for (const { el, body } of items) {
        let grip: Matter.Constraint | null = null;
        const local = (e: PointerEvent) => {
          const box = host.getBoundingClientRect();
          return { x: e.clientX - box.left, y: e.clientY - box.top };
        };
        const down = (e: PointerEvent) => {
          if (grip) return;
          el.setPointerCapture(e.pointerId);
          grip = Constraint.create({
            pointA: local(e),
            bodyB: body,
            length: 0,
            stiffness: 0.16,
            damping: 0.12,
          });
          Composite.add(engine.world, grip);
        };
        const move = (e: PointerEvent) => {
          if (grip) grip.pointA = local(e);
        };
        const up = () => {
          if (grip) Composite.remove(engine.world, grip);
          grip = null;
        };
        el.addEventListener("pointerdown", down);
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
        off.push(() => {
          el.removeEventListener("pointerdown", down);
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
        });
      }

      cleanup = () => {
        cancelAnimationFrame(frame);
        off.forEach((fn) => fn());
        Composite.clear(engine.world, false);
        Engine.clear(engine);
      };
    });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [near, hostRef]);

  return (
    <div ref={hostRef} aria-hidden="true" className={`relative overflow-hidden ${className}`}>
      {PLATES.map((name, i) => (
        <img
          key={name}
          ref={(el) => {
            plates.current[i] = el;
          }}
          src={`/landing/categories/${name}.png`}
          alt=""
          draggable={false}
          className="absolute left-0 top-0 h-20 w-20 cursor-grab touch-none select-none rounded-full object-cover opacity-0 shadow-lg shadow-black/20 active:cursor-grabbing sm:h-24 sm:w-24"
        />
      ))}
    </div>
  );
}
