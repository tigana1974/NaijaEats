import { useEffect, useRef } from "react";

/**
 * Generative adire cloth (p5.js). Each account's name seeds its own layout of
 * resist-dye motifs, so everyone's wallet card is a different piece of cloth.
 * It is drawn once and then left alone; there is no running loop.
 */
export function AdirePattern({ seed, className = "" }: { seed: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let cancelled = false;
    let instance: { remove: () => void } | undefined;

    void import("p5").then(({ default: P5 }) => {
      if (cancelled) return;
      let hash = 7;
      for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;

      instance = new P5((p: InstanceType<typeof P5>) => {
        const cell = 74;
        const motifs: ((r: number) => void)[] = [
          // Osu bamba: the full moon
          (r) => {
            for (let i = 1; i <= 4; i++) p.circle(0, 0, (r * 2 * i) / 4);
          },
          // Tied-stone burst
          (r) => {
            for (let a = 0; a < 16; a++) {
              p.push();
              p.rotate((p.TWO_PI * a) / 16);
              p.line(r * 0.3, 0, r * (a % 2 ? 0.72 : 1), 0);
              p.pop();
            }
            p.circle(0, 0, r * 0.35);
          },
          // Cassava leaf
          (r) => {
            for (let a = 0; a < 6; a++) {
              p.push();
              p.rotate((p.TWO_PI * a) / 6);
              p.ellipse(r * 0.55, 0, r * 0.85, r * 0.28);
              p.pop();
            }
          },
          // Comb-drawn cross-hatch
          (r) => {
            for (let i = -3; i <= 3; i++) {
              p.line(-r * 0.85, (i * r) / 4, r * 0.85, (i * r) / 4);
              p.line((i * r) / 4, -r * 0.85, (i * r) / 4, r * 0.85);
            }
          },
          // Spiral
          (r) => {
            p.beginShape();
            for (let a = 0; a < p.TWO_PI * 3; a += 0.25) {
              const d = (a / (p.TWO_PI * 3)) * r;
              p.vertex(Math.cos(a) * d, Math.sin(a) * d);
            }
            p.endShape();
          },
        ];

        const paint = () => {
          p.clear();
          p.randomSeed(hash);
          p.noFill();
          p.strokeCap(p.ROUND);
          const cols = Math.ceil(p.width / cell);
          const rows = Math.ceil(p.height / cell);
          for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
              p.push();
              p.translate((x + 0.5) * cell, (y + 0.5) * cell);
              // Hand-painted cloth is never quite square to itself.
              p.rotate(p.random(-0.06, 0.06));
              p.stroke(214, 224, 255, p.random(110, 190));
              p.strokeWeight(p.random(1, 1.7));
              p.random(motifs)(cell * 0.4);
              p.pop();
            }
          }
        };

        p.setup = () => {
          p.createCanvas(host.clientWidth, host.clientHeight);
          p.noLoop();
          paint();
        };
        p.windowResized = () => {
          p.resizeCanvas(host.clientWidth, host.clientHeight);
          paint();
        };
      }, host) as unknown as { remove: () => void };
    });

    return () => {
      cancelled = true;
      instance?.remove();
    };
  }, [seed]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden [&>canvas]:block ${className}`}
    />
  );
}
