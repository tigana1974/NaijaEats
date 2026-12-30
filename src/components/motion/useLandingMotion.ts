import { useEffect } from "react";
import { prefersReducedMotion } from "./env";

/**
 * Scroll behaviour for the marketing page. Lenis smooths the wheel and drives
 * GSAP ScrollTrigger from one clock. Elements opt in with attributes:
 *   data-reveal   heading lines rise into place
 *   data-deck     sticky cards settle back as the next one covers them
 *
 * All of it loads after first paint, so the page is readable before it arrives.
 */
export function useLandingMotion() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let cancelled = false;
    let cleanup = () => {};

    void (async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }, { SplitText }] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("gsap/SplitText"),
        document.fonts?.ready,
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger, SplitText);

      const lenis = new Lenis({ lerp: 0.14, anchors: { offset: -64 } });
      const tick = (time: number) => lenis.raf(time * 1000);
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      // Dialogs lock the body; Lenis has to stand down while one is open.
      const lock = new MutationObserver(() => {
        if (document.body.hasAttribute("data-scroll-locked")) lenis.stop();
        else lenis.start();
      });
      lock.observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });

      const ctx = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((heading) => {
          // Anything already on screen stays put; hiding it now would flash.
          if (heading.getBoundingClientRect().top < window.innerHeight) return;
          SplitText.create(heading, {
            type: "lines",
            mask: "lines",
            autoSplit: true,
            onSplit: (split) =>
              gsap.from(split.lines, {
                yPercent: 105,
                duration: 0.8,
                ease: "expo.out",
                stagger: 0.07,
                scrollTrigger: { trigger: heading, start: "top 88%", once: true },
              }),
          });
        });

        gsap.utils.toArray<HTMLElement>("[data-deck]").forEach((deck) => {
          const cards = Array.from(deck.children) as HTMLElement[];
          cards.slice(0, -1).forEach((card, i) => {
            gsap.to(card, {
              scale: 0.94 + i * 0.01,
              transformOrigin: "50% 0%",
              ease: "none",
              scrollTrigger: {
                trigger: cards[i + 1],
                start: "top 75%",
                end: "top 15%",
                scrub: true,
              },
            });
          });
        });
      });

      cleanup = () => {
        ctx.revert();
        lock.disconnect();
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);
}
