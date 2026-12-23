import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/naija/Logo";
import amaka from "@/assets/auth/chef-amaka.webp";
import suya from "@/assets/auth/dish-suya.webp";
import stew from "@/assets/auth/cooking-pot.webp";
import puffPuff from "@/assets/auth/dish-puffpuff.webp";
import feast from "@/assets/auth/auth-hero.webp";
import chef from "@/assets/auth/chef-portrait.webp";
import market from "@/assets/auth/vendor-kwame.webp";
import rider from "@/assets/auth/rider.webp";

export type SignupRole = "customer" | "restaurant" | "chef" | "grocery" | "rider";

type Slide = { src: string; line: string; accent: string };

/** Signing in: a slow tour of what's cooking. */
const CRAVINGS: Slide[] = [
  { src: amaka, line: "Craving", accent: "jollof?" },
  { src: suya, line: "Craving", accent: "suya?" },
  { src: stew, line: "Craving", accent: "pepper stew?" },
  { src: puffPuff, line: "Craving", accent: "puff-puff?" },
];

/** Signing up: the picture follows who you say you are. */
const WELCOMES: Record<SignupRole, Slide> = {
  customer: { src: feast, line: "The food you", accent: "grew up with." },
  restaurant: { src: stew, line: "Bring your", accent: "kitchen online." },
  chef: { src: chef, line: "Cook what", accent: "you love." },
  grocery: { src: market, line: "Your market stall,", accent: "online." },
  rider: { src: rider, line: "Deliver around", accent: "your day." },
};

const ROLE_ORDER = Object.keys(WELCOMES) as SignupRole[];
const SLIDE_MS = 4500;

/**
 * The photo at the top of sign-in and sign-up on phones. It stays put while
 * the form slides up over it. Desktop has its own photo panel instead.
 */
export function AuthHeroMobile({ role }: { role: SignupRole | null }) {
  const [tick, setTick] = useState(0);
  const touring = role === null;

  useEffect(() => {
    if (!touring) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce), (min-width: 1024px)").matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setTick((t) => t + 1);
    }, SLIDE_MS);
    return () => clearInterval(timer);
  }, [touring]);

  const slides = touring ? CRAVINGS : ROLE_ORDER.map((r) => WELCOMES[r]);
  const active = touring ? tick % CRAVINGS.length : ROLE_ORDER.indexOf(role);
  const { line, accent } = slides[active];
  // The very first photo shows at once instead of fading up from black.
  const firstView = touring && tick === 0;

  return (
    <div className="sticky top-0 h-[clamp(15rem,34svh,24rem)] shrink-0 overflow-hidden bg-[#1d1d1b] text-white lg:hidden">
      {slides.map((slide, i) => {
        // Fetch one photo ahead while touring, and only the chosen one otherwise.
        const wanted = touring ? i <= tick + 1 : i === active;
        return (
          wanted && (
            <img
              key={slide.src}
              src={slide.src}
              alt=""
              loading="lazy"
              className={`absolute inset-0 h-full w-full object-cover object-[50%_30%] transition-opacity duration-700 ease-out motion-safe:animate-[auth-drift_14s_ease-in-out_infinite_alternate] ${
                i !== active ? "opacity-0" : firstView ? "" : "starting:opacity-0"
              }`}
            />
          )
        );
      })}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(29,29,27,0.6)_0%,rgba(29,29,27,0.05)_38%,rgba(29,29,27,0.85)_100%)]" />

      <div className="relative flex h-full flex-col justify-between px-6 pb-14 pt-[max(env(safe-area-inset-top),1.25rem)]">
        <Link to="/" className="flex min-h-11 items-center gap-2.5 self-start">
          <Logo className="h-10 w-10 rounded-full ring-2 ring-white/30" />
          <span className="font-display text-lg font-semibold">Naija Eats</span>
        </Link>
        <p
          key={accent}
          className="font-display text-[2.125rem] font-semibold leading-[1.1] tracking-tight motion-safe:animate-[auth-line_500ms_cubic-bezier(0.23,1,0.32,1)_both]"
        >
          {line} <span className="block text-[#facc15]">{accent}</span>
        </p>
      </div>

      <style>{`
        @keyframes auth-drift { from { transform: scale(1.02); } to { transform: scale(1.12) translateY(-2%); } }
        @keyframes auth-line { from { opacity: 0; transform: translateY(10px); } }
      `}</style>
    </div>
  );
}
