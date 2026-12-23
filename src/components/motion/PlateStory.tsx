import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion, useNearViewport } from "./env";
import { LAYERS, poseAt, STAGE } from "./plate-layers";

const FILES = import.meta.glob<string>("../../assets/plate/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const photo = (name: string) => FILES[`../../assets/plate/${name}.webp`];

const CHAPTERS = [
  {
    title: "Start with a full plate.",
    copy: "Fried rice, chicken, peppered beef and coleslaw. The plate everyone watches for at the party.",
  },
  {
    title: "Fried rice, grain by grain.",
    copy: "Golden with curry and thyme. The peas and carrots go in last, so they keep their bite.",
  },
  {
    title: "Chicken that means it.",
    copy: "Seasoned deep, fried crisp, then turned in pepper sauce until it clings. The beef gets the same treatment.",
  },
  {
    title: "Coleslaw to cool it down.",
    copy: "Creamy, crunchy and cold against all that pepper. Now find someone near you who makes it.",
  },
];

/** Scroll lifts a real plate of food apart, one part at a time, then serves it again. */
export function PlateStory() {
  const [sectionRef, near] = useNearViewport<HTMLElement>("200px");
  const stageRef = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (!near || !section || !stage) return;

    const still = prefersReducedMotion();
    const parts = Array.from(stage.querySelectorAll<HTMLElement>("[data-layer]"));
    const pointer = { x: 0, y: 0 };
    const lean = { x: 0, y: 0 };
    let frame = 0;
    let before = 0;
    let shown = -1;

    const read = () => {
      const box = section.getBoundingClientRect();
      const p = -box.top / (box.height - window.innerHeight);
      return Math.min(1, Math.max(0, p));
    };

    const draw = (now: number) => {
      const target = read();
      setChapter(Math.min(CHAPTERS.length - 1, Math.floor(target * CHAPTERS.length)));
      if (still) return;

      // Ease towards the scroll position, so a wheel notch or flick stays smooth.
      const catchUp = 1 - Math.exp(-Math.min(64, now - before) / 90);
      before = now;
      shown = shown < 0 ? target : shown + (target - shown) * catchUp;
      lean.x += (pointer.x - lean.x) * catchUp;
      lean.y += (pointer.y - lean.y) * catchUp;

      const unit = stage.clientWidth / 100;
      stage.style.transform = `rotate(${(shown - 0.5) * 5}deg)`;
      LAYERS.forEach((layer, i) => {
        const [x, y, turn, scale] = layer.moves ? poseAt(layer.moves, shown) : [0, 0, 0, 1];
        // Parts resting on the plate hold still; anything in the air drifts.
        const aloft = i > 5 ? 1 : Math.min(1, (Math.abs(x) + Math.abs(y)) / 12);
        const bob = Math.sin(now / 1100 + i * 1.7) * layer.float * aloft;
        const dx = (x + lean.x * layer.float * 2.4 * aloft) * unit;
        const dy = (y + bob * 0.8 + lean.y * layer.float * 2.4 * aloft) * unit;
        parts[i].style.transform =
          `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0) rotate(${(turn + bob * 2).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      });
      frame = requestAnimationFrame(draw);
    };

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    const onScroll = () => draw(0);

    if (still) {
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    } else {
      frame = requestAnimationFrame(draw);
      window.addEventListener("pointermove", onPointer, { passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [near, sectionRef]);

  return (
    <section
      ref={sectionRef}
      aria-label="What goes into a plate of Nigerian fried rice"
      className="relative h-[400vh] bg-[#f3e3c3]"
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="mx-auto flex h-full max-w-7xl flex-col px-4 pb-10 pt-20 sm:px-6 lg:flex-row-reverse lg:items-center lg:gap-6 lg:pb-4">
          <div className="grid min-h-0 w-full flex-1 place-items-center [container-type:size] lg:h-full lg:flex-[1.35]">
            <div
              ref={stageRef}
              aria-hidden
              className="relative w-[min(100cqw,81.7cqh)] lg:w-[min(100cqw,74cqh)]"
              style={{ aspectRatio: `${STAGE.width} / ${STAGE.height}` }}
            >
              <div className="absolute left-[8%] top-[62%] h-[34%] w-[84%] rotate-[14deg] rounded-[50%] bg-[radial-gradient(closest-side,rgba(74,45,16,0.42),rgba(74,45,16,0))]" />
              {LAYERS.map(({ name, box: [left, top, width, height] }) => (
                <img
                  key={name}
                  data-layer={name}
                  src={photo(name)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none absolute max-w-none select-none will-change-transform"
                  style={{
                    left: `${(left / STAGE.width) * 100}%`,
                    top: `${(top / STAGE.height) * 100}%`,
                    width: `${(width / STAGE.width) * 100}%`,
                    height: `${(height / STAGE.height) * 100}%`,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="relative grid w-full shrink-0 lg:flex-1 lg:shrink">
            {CHAPTERS.map((c, i) => (
              <div
                key={c.title}
                className={`col-start-1 row-start-1 transition-[opacity,transform] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  i === chapter
                    ? "translate-y-0 opacity-100 delay-150 duration-300"
                    : `opacity-0 duration-150 ${i < chapter ? "-translate-y-3" : "translate-y-3"}`
                }`}
              >
                <h2 className="text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight text-[#2a1a0c] sm:text-5xl lg:text-6xl">
                  {c.title}
                </h2>
                <p className="mt-4 max-w-sm text-base leading-7 text-[#2a1a0c]/75">{c.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
