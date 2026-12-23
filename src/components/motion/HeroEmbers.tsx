import { useEffect } from "react";
import { prefersReducedMotion, useNearViewport } from "./env";

/** Charcoal embers and steam lifting off the hero platter (PixiJS). Decorative. */
export function HeroEmbers({ className = "" }: { className?: string }) {
  const [ref, near] = useNearViewport<HTMLDivElement>("0px");

  useEffect(() => {
    const host = ref.current;
    if (!near || !host || prefersReducedMotion()) return;
    let cancelled = false;
    let destroy = () => {};

    void (async () => {
      const { Application, Sprite, Texture } = await import("pixi.js");
      const app = new Application();
      try {
        await app.init({
          resizeTo: host,
          backgroundAlpha: 0,
          antialias: false,
          resolution: Math.min(window.devicePixelRatio, 1.5),
          autoDensity: true,
        });
      } catch {
        return; // No WebGL: the photograph stands on its own.
      }
      const kill = () => app.destroy(true, { children: true, texture: true });
      if (cancelled) return kill();
      host.appendChild(app.canvas);
      destroy = kill;

      const glow = (stops: [number, string][]) => {
        const c = document.createElement("canvas");
        c.width = c.height = 64;
        const g = c.getContext("2d")!;
        const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        stops.forEach(([at, color]) => fill.addColorStop(at, color));
        g.fillStyle = fill;
        g.fillRect(0, 0, 64, 64);
        return Texture.from(c);
      };
      const ember = glow([
        [0, "rgba(255,238,190,1)"],
        [0.25, "rgba(255,150,60,.85)"],
        [1, "rgba(227,74,47,0)"],
      ]);
      const steam = glow([
        [0, "rgba(255,250,240,.5)"],
        [1, "rgba(255,250,240,0)"],
      ]);

      const small = host.clientWidth < 640;
      const spawn = (kind: "ember" | "steam") => {
        const sprite = new Sprite(kind === "ember" ? ember : steam);
        sprite.anchor.set(0.5);
        if (kind === "ember") sprite.blendMode = "add";
        app.stage.addChild(sprite);
        const p = { sprite, kind, x: 0, y: 0, vy: 0, size: 0, phase: 0, life: 0, age: 0 };
        const reset = (first: boolean) => {
          // The platter sits on the right on wide screens, centred on phones.
          p.x = (small ? 0.1 + Math.random() * 0.8 : 0.48 + Math.random() * 0.5) * app.screen.width;
          p.y = (0.55 + Math.random() * 0.45) * app.screen.height;
          p.vy = kind === "ember" ? 26 + Math.random() * 46 : 14 + Math.random() * 14;
          p.size = kind === "ember" ? 0.05 + Math.random() * 0.11 : 2.4 + Math.random() * 2.6;
          p.phase = Math.random() * Math.PI * 2;
          p.life = kind === "ember" ? 4 + Math.random() * 5 : 7 + Math.random() * 5;
          p.age = first ? Math.random() * p.life : 0;
          if (first) p.y -= p.vy * p.age;
        };
        reset(true);
        return { p, reset };
      };
      const particles = [
        ...Array.from({ length: small ? 5 : 9 }, () => spawn("steam")),
        ...Array.from({ length: small ? 18 : 42 }, () => spawn("ember")),
      ];

      app.ticker.add(({ deltaMS }) => {
        const dt = Math.min(deltaMS, 50) / 1000;
        for (const { p, reset } of particles) {
          p.age += dt;
          if (p.age > p.life) reset(false);
          p.y -= p.vy * dt;
          const t = p.age / p.life;
          const fade = Math.sin(Math.PI * t);
          p.sprite.x = p.x + Math.sin(p.phase + p.age * 1.3) * (p.kind === "ember" ? 14 : 26);
          p.sprite.y = p.y;
          p.sprite.scale.set(p.size * (p.kind === "steam" ? 1 + t * 0.8 : 1));
          p.sprite.alpha =
            p.kind === "steam" ? fade * 0.16 : fade * (0.7 + 0.3 * Math.sin(p.age * 9 + p.phase));
        }
      });
    })();

    return () => {
      cancelled = true;
      destroy();
    };
  }, [near, ref]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    />
  );
}
