import { useEffect, useRef } from "react";
import { Bike, Home, Store } from "@/components/icons";
import { prefersReducedMotion } from "./env";

const PROGRESS: Record<string, number> = {
  pending: 0,
  accepted: 0.14,
  preparing: 0.3,
  ready: 0.46,
  picked_up: 0.74,
  delivered: 1,
};

/**
 * The road from kitchen to door, drawn with Paper.js. The rider sits at a
 * point on the curve that matches the order's stage; it shows progress through
 * the stages, not the rider's live position (the map behind it does that).
 */
export function OrderJourney({ status }: { status: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const riderRef = useRef<HTMLSpanElement>(null);
  const target = useRef(PROGRESS[status] ?? 0);
  const wake = useRef(() => {});

  useEffect(() => {
    target.current = PROGRESS[status] ?? 0;
    wake.current();
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const rider = riderRef.current;
    if (!canvas || !rider) return;
    let cancelled = false;
    let cleanup = () => {};

    void import("paper/dist/paper-core").then((mod) => {
      if (cancelled) return;
      const paper = mod.default ?? mod;
      const scope = new paper.PaperScope();
      scope.setup(canvas);

      let road: paper.Path;
      let done: paper.Path | undefined;
      let at = prefersReducedMotion() ? target.current : 0;

      const place = () => {
        const length = road.length;
        done?.remove();
        done = road.clone();
        done.dashArray = [];
        done.strokeColor = "#ff4d4d";
        done.splitAt(Math.max(0.5, at * length))?.remove();
        const point = road.getPointAt(Math.min(length, at * length));
        rider.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -50%)`;
        rider.style.opacity = "1";
      };

      const build = () => {
        scope.project.activeLayer.removeChildren();
        done = undefined;
        const { width, height } = scope.view.size;
        const x = (t: number) => 22 + t * (width - 44);
        road = new scope.Path({
          segments: [
            [x(0), height * 0.62],
            [x(0.24), height * 0.28],
            [x(0.5), height * 0.7],
            [x(0.76), height * 0.3],
            [x(1), height * 0.62],
          ],
          strokeColor: "#d9d6cd",
          strokeWidth: 3,
          strokeCap: "round",
          dashArray: [1, 9],
        });
        road.smooth({ type: "continuous" });
        place();
      };

      const step = () => {
        const gap = target.current - at;
        if (Math.abs(gap) < 0.001 || prefersReducedMotion()) {
          at = target.current;
          scope.view.onFrame = null;
        } else {
          at += gap * 0.06;
        }
        place();
      };
      wake.current = () => {
        scope.view.onFrame = step;
      };

      build();
      wake.current();

      const resize = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        if (!width || width === scope.view.size.width) return;
        scope.view.viewSize = new scope.Size(width, height);
        build();
      });
      resize.observe(canvas.parentElement!);

      cleanup = () => {
        wake.current = () => {};
        resize.disconnect();
        scope.view.onFrame = null;
        scope.project.remove();
      };
    });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  const end =
    "absolute top-[62%] grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white ring-1 ring-zinc-200";

  return (
    <div className="relative h-20" aria-hidden="true">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <span className={`${end} left-1 text-zinc-700`}>
        <Store className="h-[18px] w-[18px]" />
      </span>
      <span className={`${end} right-1 text-zinc-700`}>
        <Home className="h-[18px] w-[18px]" />
      </span>
      <span
        ref={riderRef}
        className="absolute left-0 top-0 grid h-10 w-10 place-items-center rounded-full bg-[var(--brand-clay)] text-white opacity-0 shadow-lg shadow-red-500/30"
      >
        <Bike className="h-5 w-5" />
      </span>
    </div>
  );
}
