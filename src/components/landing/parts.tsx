import { useEffect, useState, type ReactNode } from "react";
import { linkOptions } from "@tanstack/react-router";

export const CORNER =
  "absolute text-[11px] font-medium uppercase leading-[1.5] tracking-[0.14em] tabular-nums text-white/90 [text-shadow:0_0_3px_rgba(0,0,0,0.9),0_0_12px_rgba(0,0,0,0.95)]";
export const BUTTON =
  "inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-[8px] bg-primary px-6 text-[15px] font-semibold tracking-tight text-primary-foreground transition-[filter,scale] duration-200 hover:brightness-110 active:scale-[0.98]";
export const SOFT_BUTTON =
  "lp-soft-button inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-[8px] px-6 text-[15px] font-semibold tracking-tight text-white transition-[scale] duration-200 active:scale-[0.98]";

export const SIGN_UP = linkOptions({ to: "/auth", search: { mode: "signup" } });
export const SIGN_IN = linkOptions({ to: "/auth", search: { mode: "signin" } });

/** Used by the header menus and the footer. */
export const ORDER_LINKS = [
  {
    label: "Restaurants",
    detail: "Kitchens cooking near you",
    link: linkOptions({ to: "/restaurants" }),
  },
  {
    label: "Groceries",
    detail: "Yam, palm oil and ata rodo",
    link: linkOptions({ to: "/groceries" }),
  },
  {
    label: "Private chefs",
    detail: "Someone to cook for your guests",
    link: linkOptions({ to: "/chefs" }),
  },
  { label: "Meal plans", detail: "A week of dinners at once", link: linkOptions({ to: "/book" }) },
];
export const EXPLORE_LINKS = [
  { label: "How it works", detail: "From craving to your door", hash: "#how-it-works" },
  { label: "What's inside", detail: "Everything NaijaEats does", hash: "#features" },
  { label: "On the menu", detail: "Dishes you can order now", hash: "#dishes" },
  { label: "Questions", detail: "Before you order", hash: "#faq" },
];
export const PARTNER_LINKS = [
  {
    label: "Restaurants",
    detail: "Take orders online",
    link: linkOptions({ to: "/auth", search: { mode: "signup", role: "restaurant" } }),
  },
  {
    label: "Chefs",
    detail: "Get booked at your price",
    link: linkOptions({ to: "/auth", search: { mode: "signup", role: "chef" } }),
  },
  {
    label: "Grocers",
    detail: "Put your shop online",
    link: linkOptions({ to: "/auth", search: { mode: "signup", role: "grocery" } }),
  },
  {
    label: "Riders",
    detail: "Deliver when it suits you",
    link: linkOptions({ to: "/auth", search: { mode: "signup", role: "rider" } }),
  },
];

/** Local time in a city. Filled in after mount so server and browser markup match. */
export function CityTime({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState("--:--");
  useEffect(() => {
    const format = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    });
    const tick = () => setTime(format.format(new Date()));
    tick();
    const timer = window.setInterval(tick, 10_000);
    return () => window.clearInterval(timer);
  }, [timeZone]);
  return <>{time}</>;
}

/** Brings everything marked `data-reveal` into focus as it scrolls into view. */
export function useReveal() {
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          (target as HTMLElement).dataset.in = "";
          seen.unobserve(target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll(".lp [data-reveal]").forEach((item) => seen.observe(item));
    return () => seen.disconnect();
  }, []);
}

/** A title whose words come into focus one after another. */
export function Title({ children, className = "" }: { children: string; className?: string }) {
  return (
    <h2
      aria-label={children}
      className={`text-balance text-[clamp(31px,4.6vw,50px)] font-medium leading-[1.06] tracking-[-0.035em] text-white ${className}`}
    >
      {children.split(" ").map((word, i) => (
        <span key={i} aria-hidden="true">
          <span
            data-reveal
            className="inline-block"
            style={{ transitionDelay: `${80 + i * 55}ms` }}
          >
            {word}
          </span>{" "}
        </span>
      ))}
    </h2>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return (
    <p
      data-reveal
      className="mb-4 text-[11px] font-medium uppercase leading-[1.5] tracking-[0.14em] text-white/60"
    >
      {children}
    </p>
  );
}
