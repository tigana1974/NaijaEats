import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, linkOptions } from "@tanstack/react-router";
import { ArrowUp } from "@/components/icons";
import { prefersReducedMotion } from "@/components/motion/env";
import { Logo } from "@/components/naija/Logo";
import chef from "@/assets/auth/chef-portrait.webp";
import feast from "@/assets/auth/auth-hero.webp";
import grocer from "@/assets/auth/vendor-kwame.webp";
import puffPuff from "@/assets/auth/dish-puffpuff.webp";
import stew from "@/assets/auth/cooking-pot.webp";
import suya from "@/assets/auth/dish-suya.webp";
import egusi from "@/assets/dish-egusi.jpg";
import pot from "@/assets/hero-jollof.jpg";
import { groceryMarket } from "@/assets/landing-images";
import { Kicker, Title } from "./parts";

const WAYS = [
  {
    name: "Dinner tonight",
    copy: "Order from kitchens near you that cook it the way you remember, and follow it to your door.",
    action: "See restaurants",
    link: linkOptions({ to: "/restaurants" }),
    message: "Two plates of jollof, plenty pepper",
    photos: [suya, "/landing/dish4.jpg", stew],
  },
  {
    name: "A house full of guests",
    copy: "Book a private chef for the day. Send an offer, agree the price, then stay with your people.",
    action: "Find a chef",
    link: linkOptions({ to: "/chefs" }),
    message: "Can you cook for 20 people on Saturday?",
    photos: [feast, chef, "/landing/cooked-culture.jpg"],
  },
  {
    name: "A proper pantry",
    copy: "Yam, palm oil, stockfish and ata rodo from African grocers, without the trip across town.",
    action: "Shop groceries",
    link: linkOptions({ to: "/groceries" }),
    message: "Two tubers of yam, palm oil and ata rodo",
    photos: [groceryMarket, grocer, pot],
  },
  {
    name: "The whole week",
    copy: "Choose your dishes and the days you want them, then place the plan as one order.",
    action: "Plan my meals",
    link: linkOptions({ to: "/book" }),
    message: "Egusi on Monday, rice and stew on Wednesday",
    photos: [puffPuff, "/landing/dish3.jpg", egusi],
  },
];

function Typed({ text, run }: { text: string; run: boolean }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (prefersReducedMotion()) return setCount(text.length);
    const timer = window.setInterval(
      () =>
        setCount((value) => {
          if (value >= text.length) window.clearInterval(timer);
          return Math.min(text.length, value + 1);
        }),
      42,
    );
    return () => window.clearInterval(timer);
  }, [text, run]);
  return (
    <>
      {text.slice(0, count)}
      {count < text.length && (
        <span className="lp-live ml-px inline-block h-[1em] w-px translate-y-[2px] bg-primary" />
      )}
    </>
  );
}

export function WaysToEat() {
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const way = WAYS[active];

  useEffect(() => {
    if (!host.current) return;
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setSeen(true);
        watch.disconnect();
      },
      { threshold: 0.3 },
    );
    watch.observe(host.current);
    return () => watch.disconnect();
  }, []);

  return (
    <section id="chefs" className="lp-wrap scroll-mt-16 py-20 md:py-28">
      <div className="text-center">
        <Kicker>Ways to eat</Kicker>
        <Title>One table, whatever the occasion</Title>
      </div>
      <div ref={host} className="mt-10 grid gap-4 md:mt-14 md:grid-cols-[0.72fr_1.28fr] md:gap-8">
        <div data-reveal className="md:min-h-[440px]">
          {WAYS.map((item, index) => {
            const on = active === index;
            return (
              <div
                key={item.name}
                className={`rounded-[14px] px-5 transition-colors duration-500 ${on ? "bg-white/[0.06]" : ""}`}
              >
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() => setActive(index)}
                  className={`w-full py-4 text-left text-[20px] font-medium tracking-[-0.02em] transition-colors duration-500 md:text-[22px] ${on ? "text-white" : "text-white/55 hover:text-white/80"}`}
                >
                  {item.name}
                </button>
                <div className={`lp-fold ${on ? "is-open" : ""}`}>
                  <div className="min-h-0 overflow-hidden">
                    <p className="text-[15px] leading-[1.6] text-white/70">{item.copy}</p>
                    <Link {...item.link} className="lp-more mb-3 mt-2">
                      {item.action} <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div
          data-reveal
          aria-hidden="true"
          className="lp-panel flex flex-col gap-3 rounded-[14px] p-4 md:p-5"
        >
          <div
            key={active}
            className="lp-stage relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-[10px] md:min-h-[370px]"
          >
            {way.photos.map((photo, index) => (
              <img
                key={photo}
                src={photo}
                alt=""
                loading="lazy"
                className={`lp-fan absolute aspect-[4/5] w-[44%] max-w-[250px] rounded-[12px] object-cover shadow-[0_24px_60px_rgba(0,0,0,0.5)] ${index === 1 ? "z-10" : ""}`}
                style={
                  {
                    "--x": `${(index - 1) * 62}%`,
                    "--r": `${(index - 1) * 7}deg`,
                    "--s": index === 1 ? 1 : 0.86,
                    animationDelay: `${index * 110}ms`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <div className="flex min-h-[60px] items-center gap-3 rounded-[10px] bg-background/80 px-4 py-3">
            <Logo className="h-7 w-7 shrink-0" />
            <span className="min-w-0 flex-1 text-[14px] font-medium text-white">
              <Typed key={active} text={way.message} run={seen} />
            </span>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[6px] bg-white text-black">
              <ArrowUp className="h-4 w-4" />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
