import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion, useNearViewport } from "./env";

const JollofScene = lazy(() => import("./JollofScene"));

const CHAPTERS = [
  {
    title: "Start with a full bowl.",
    copy: "Party jollof: smoky, red all the way through, and gone before the speeches end.",
  },
  {
    title: "Long-grain, parboiled.",
    copy: "Each grain stays separate, so it can drink the stew without turning soft.",
  },
  {
    title: "Tomato, onion, ata rodo.",
    copy: "Fried down until the oil rises. Scotch bonnet decides how brave you are.",
  },
  {
    title: "Dodo on the side.",
    copy: "Ripe plantain, fried until the edges catch. Now find someone near you who makes it.",
  },
];

/** Falls back to nothing if WebGL is unavailable; the text still tells the story. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Scroll takes a bowl of jollof apart and puts it back together. */
export function JollofStory() {
  const [sectionRef, near] = useNearViewport<HTMLElement>("400px");
  const [wanted, setWanted] = useState(false);
  const [chapter, setChapter] = useState(0);
  const progress = useRef(0);

  useEffect(() => {
    if (near) setWanted(true);
  }, [near]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!near || !section) return;
    const read = () => {
      const box = section.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -box.top / (box.height - window.innerHeight)));
      // With reduced motion the scene holds on its exploded view.
      progress.current = prefersReducedMotion() ? 0.6 : p;
      setChapter(Math.min(CHAPTERS.length - 1, Math.floor(p * CHAPTERS.length)));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [near, sectionRef]);

  return (
    <section
      ref={sectionRef}
      aria-label="What goes into a bowl of jollof"
      className="relative h-[340vh] bg-[#f3e3c3]"
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="absolute inset-0">
          {wanted && (
            <SceneBoundary>
              <Suspense fallback={null}>
                <JollofScene progress={progress} active={near} />
              </Suspense>
            </SceneBoundary>
          )}
        </div>
        <div className="pointer-events-none relative mx-auto flex h-full max-w-7xl items-end px-4 pb-14 sm:px-6 lg:items-center lg:pb-0">
          <div className="grid w-full max-w-md">
            {CHAPTERS.map((c, i) => (
              <div
                key={c.title}
                className={`col-start-1 row-start-1 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  i === chapter
                    ? "translate-y-0 opacity-100 delay-100"
                    : `opacity-0 ${i < chapter ? "-translate-y-3" : "translate-y-3"}`
                }`}
              >
                <h2 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-[#2a1a0c] sm:text-5xl lg:text-6xl">
                  {c.title}
                </h2>
                <p className="mt-4 max-w-sm text-base leading-7 text-[#2a1a0c]/70">{c.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
