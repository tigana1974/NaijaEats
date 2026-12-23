import { useEffect } from "react";
import { onSplashExit, prefersReducedMotion, splashIsCovering } from "./env";

/**
 * Scroll behaviour for the marketing page.
 *
 *  - Lenis smooths wheel scrolling and the in-page anchor links.
 *  - GSAP ScrollTrigger owns everything tied to scroll position.
 *  - AOS owns the one-off section reveals (data-aos attributes).
 *
 * All three load after first paint, so the page is readable before they arrive.
 */
export function useLandingMotion() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let cancelled = false;
    let cleanup = () => {};

    void (async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }, { default: AOS }] = await Promise.all(
        [
          import("lenis"),
          import("gsap"),
          import("gsap/ScrollTrigger"),
          import("aos"),
          import("aos/dist/aos.css"),
        ],
      );
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      const lenis = new Lenis({ lerp: 0.12, anchors: { offset: -72 } });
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

      AOS.init({ once: true, duration: 600, offset: 60, easing: "ease-out-cubic" });

      let offSplash = () => {};
      const ctx = gsap.context(() => {
        if (splashIsCovering()) {
          const intro = gsap
            .timeline({ paused: true, defaults: { ease: "power4.out" } })
            .from("[data-hero-image]", { scale: 1.14, duration: 1.6 }, 0)
            .from("[data-hero-line]", { yPercent: 105, duration: 0.9, stagger: 0.09 }, 0.1)
            .from("[data-hero-rise]", { y: 18, autoAlpha: 0, duration: 0.7, stagger: 0.07 }, 0.35);
          offSplash = onSplashExit(() => intro.play());
        }

        gsap.to("[data-hero-parallax]", {
          yPercent: 14,
          ease: "none",
          scrollTrigger: { trigger: "#top", start: "top top", end: "bottom top", scrub: true },
        });

        gsap.fromTo(
          "[data-step-line]",
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: {
              trigger: "[data-steps]",
              start: "top 70%",
              end: "bottom 55%",
              scrub: 0.4,
            },
          },
        );
        gsap.utils.toArray<HTMLElement>("[data-step]").forEach((step) => {
          ScrollTrigger.create({
            trigger: step,
            start: "top 66%",
            onEnter: () => step.setAttribute("data-lit", ""),
            onLeaveBack: () => step.removeAttribute("data-lit"),
          });
        });

        gsap.utils.toArray<HTMLElement>("[data-drift]").forEach((img) => {
          gsap.fromTo(
            img,
            { yPercent: -7 },
            {
              yPercent: 7,
              ease: "none",
              scrollTrigger: { trigger: img.parentElement, scrub: true },
            },
          );
        });
      });

      cleanup = () => {
        offSplash();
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
