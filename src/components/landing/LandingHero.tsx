import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { prefersReducedMotion } from "@/components/motion/env";
import { Logo } from "@/components/naija/Logo";
import { LightRing } from "./LightRing";
import { BUTTON, CityTime, CORNER, SIGN_UP } from "./parts";

const DINNERS = [
  "party jollof",
  "beef suya",
  "egusi soup",
  "pounded yam",
  "pepper soup",
  "fried plantain",
];

/** The last words of the headline, changing every few seconds. */
function ChangingDish() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex((value) => value + 1);
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span key={index} className={`inline-block ${index ? "lp-word" : ""}`}>
      {DINNERS[index % DINNERS.length]}
    </span>
  );
}

/** A headline inside a ring of light that you scroll through. */
export function LandingHero() {
  const gone = useRef(0);
  const pin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const onScroll = () => {
      const value = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.8)));
      gone.current = value;
      pin.current?.style.setProperty("--gone", value.toFixed(3));
      pin.current?.toggleAttribute("data-past", value > 0.42);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <section id="top" className="lp-stage-track relative">
      <div ref={pin} className="sticky top-0 h-[100svh] min-h-[600px] overflow-hidden">
        <LightRing gone={gone} />
        <div
          aria-hidden="true"
          className="lp-hero-text pointer-events-none absolute inset-0 hidden md:block"
        >
          <p className={`${CORNER} left-10 top-28`}>
            Restaurants / Private chefs
            <br />
            Groceries / Meal plans
          </p>
          <p className={`${CORNER} right-10 top-28 text-right`}>
            Lagos <CityTime timeZone="Africa/Lagos" />
            <br />
            London <CityTime timeZone="Europe/London" />
          </p>
          <p className={`${CORNER} bottom-9 left-10`}>Scroll to enter</p>
          <p className={`${CORNER} bottom-9 right-10 text-right`}>Cooked with culture</p>
        </div>

        <div className="lp-hero-text relative z-10 flex h-full flex-col items-center justify-center px-5 pt-6 text-center">
          <div className="mb-7 flex items-center gap-3 md:mb-8">
            <Logo className="h-12 w-12" />
            <span className="text-[30px] font-semibold tracking-[-0.04em] text-white">
              NaijaEats
            </span>
          </div>
          <h1 className="text-[min(8.6vw,44px)] font-medium leading-[1.1] tracking-[-0.04em] text-white md:text-[clamp(36px,4.7vw,58px)]">
            <span className="sr-only">Taste home tonight. African food, delivered.</span>
            <span
              aria-hidden="true"
              className="lp-focus-in block"
              style={{ animationDelay: "0.25s" }}
            >
              Taste home tonight.
            </span>
            <span
              aria-hidden="true"
              className="lp-focus-in block whitespace-nowrap text-primary"
              style={{ animationDelay: "0.4s" }}
            >
              Order <ChangingDish />
            </span>
          </h1>
          <p
            className="lp-focus-in mt-5 max-w-[330px] text-balance text-[15.5px] leading-[1.55] text-white/75 md:max-w-[460px] md:text-[17px]"
            style={{ animationDelay: "0.6s" }}
          >
            Meals from African kitchens, private chefs for your guests, and the groceries you grew
            up with.
          </p>
          <div className="lp-focus-in mt-7" style={{ animationDelay: "0.75s" }}>
            <Link {...SIGN_UP} className={BUTTON}>
              Start ordering
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
