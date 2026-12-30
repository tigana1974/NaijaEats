import { useEffect } from "react";
import { prefersReducedMotion, useNearViewport } from "./env";

type Vec = [number, number, number];
const DOTS = 230;

const place = (lat: number, lon: number): Vec => {
  const a = (lat * Math.PI) / 180;
  const o = (lon * Math.PI) / 180;
  return [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)];
};
const LAGOS = place(6.5, 3.4);
const LONDON = place(51.5, -0.1);

/** Points spread evenly over a sphere, each joined to its two nearest neighbours. */
function buildGlobe() {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const points = Array.from({ length: DOTS }, (_, i): Vec => {
    const y = 1 - (i / (DOTS - 1)) * 2;
    const ring = Math.sqrt(1 - y * y);
    return [Math.cos(golden * i) * ring, y, Math.sin(golden * i) * ring];
  });
  const links = points.flatMap((a, i) =>
    points
      .map((b, j) => ({ j, d: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }))
      .filter(({ j }) => j > i)
      .sort((m, n) => m.d - n.d)
      .slice(0, 2)
      .map(({ j }) => [i, j] as const),
  );
  // The route home, lifted off the surface in the middle.
  const route = Array.from({ length: 49 }, (_, s): Vec => {
    const t = s / 48;
    const v = LAGOS.map((n, k) => n * (1 - t) + LONDON[k] * t) as Vec;
    const lift = (1 + Math.sin(Math.PI * t) * 0.24) / Math.hypot(...v);
    return [v[0] * lift, v[1] * lift, v[2] * lift];
  });
  return { points, links, route };
}

/** A globe of dots with food travelling between Lagos and London. Decorative. */
export function TravelGlobe({ className = "" }: { className?: string }) {
  const [ref, near] = useNearViewport<HTMLCanvasElement>("0px");

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!near || !canvas || !ctx) return;
    const { points, links, route } = buildGlobe();
    const pointer = { x: 0, y: 0 };
    const lean = { x: 0, y: 0 };
    let frame = 0;
    let before = 0;

    const draw = (now: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio, 2);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const follow = 1 - Math.exp(-Math.min(64, now - before) / 260);
      before = now;
      lean.x += (pointer.x - lean.x) * follow;
      lean.y += (pointer.y - lean.y) * follow;
      // Swings rather than spins, so the route always faces the reader.
      const yaw = Math.sin(now / 6500) * 0.4 + lean.x * 0.3 - 0.1;
      const pitch = 0.42 + lean.y * 0.2;
      const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      const radius = Math.min(width, height) * 0.4;
      const project = ([x, y, z]: Vec): Vec => {
        const x1 = x * cy + z * sy;
        const z1 = z * cy - x * sy;
        const y1 = y * cp - z1 * sp;
        return [width / 2 + x1 * radius, height / 2 - y1 * radius, y * sp + z1 * cp];
      };
      const flat = points.map(project);

      ctx.lineWidth = 0.8;
      ctx.strokeStyle = "#e34a2f";
      for (const [a, b] of links) {
        ctx.globalAlpha = 0.05 + Math.max(0, (flat[a][2] + flat[b][2]) / 2) * 0.17;
        ctx.beginPath();
        ctx.moveTo(flat[a][0], flat[a][1]);
        ctx.lineTo(flat[b][0], flat[b][1]);
        ctx.stroke();
      }
      flat.forEach(([x, y, z], i) => {
        ctx.globalAlpha = 0.12 + (z + 1) * 0.28;
        ctx.fillStyle = i % 5 === 0 ? "#e34a2f" : "#171417";
        ctx.beginPath();
        ctx.arc(x, y, 1.2 + (z + 1) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      });

      const path = route.map(project);
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.globalAlpha = 1;
      const dot = (at: Vec, size: number, fill: string) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(at[0], at[1], size, 0, Math.PI * 2);
        ctx.fill();
      };
      for (const end of [path[0], path[path.length - 1]]) {
        dot(end, 6, "#e34a2f");
        dot(end, 2.5, "#fff");
      }
      const t = 0.5 - Math.cos(now / 1500) / 2;
      dot(path[Math.round(t * (path.length - 1))], 5, "#f0bd43");
    };

    if (prefersReducedMotion()) {
      draw(0);
      const redraw = new ResizeObserver(() => draw(0));
      redraw.observe(canvas);
      return () => redraw.disconnect();
    }

    const loop = (now: number) => {
      draw(now);
      frame = requestAnimationFrame(loop);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    frame = requestAnimationFrame(loop);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
    };
  }, [near, ref]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
