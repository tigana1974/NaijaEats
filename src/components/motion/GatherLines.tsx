import { useEffect } from "react";
import { prefersReducedMotion, useNearViewport } from "./env";

const LINES = 16;
const STEPS = 48;

/** Many strands drawn together at one table. Decorative. */
export function GatherLines({ className = "" }: { className?: string }) {
  const [ref, near] = useNearViewport<HTMLCanvasElement>("0px");

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!near || !canvas || !ctx) return;
    let frame = 0;

    const draw = (seconds: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio, 2);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < LINES; i++) {
        const gold = i % 4 === 0;
        const spread = i / (LINES - 1) - 0.5;
        ctx.strokeStyle = gold ? "#f0bd43" : "#e34a2f";
        ctx.globalAlpha = gold ? 0.5 : 0.3;
        ctx.lineWidth = gold ? 1.4 : 1;
        ctx.beginPath();
        for (let s = 0; s <= STEPS; s++) {
          const t = s / STEPS;
          const open = Math.pow(Math.abs(t - 0.5) * 2, 1.6);
          const drift = Math.sin(seconds * 0.35 + i * 0.5 + t * 4) * 16 * open;
          const y = height * 0.5 + spread * height * 1.25 * open + drift;
          if (s) ctx.lineTo(t * width, y);
          else ctx.moveTo(0, y);
        }
        ctx.stroke();
      }
    };

    if (prefersReducedMotion()) {
      draw(0);
      return;
    }
    const loop = (now: number) => {
      draw(now / 1000);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [near, ref]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
