import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { Logo } from "@/components/naija/Logo";
import {
  CityTime,
  EXPLORE_LINKS,
  ORDER_LINKS,
  PARTNER_LINKS,
  SIGN_IN,
  SIGN_UP,
} from "@/components/landing/parts";

const linkClass =
  "inline-block py-2 text-[14.5px] text-white/65 transition-colors duration-150 hover:text-white";

function LinkGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-[14.5px] font-semibold text-white">{title}</h3>
      <ul>{children}</ul>
    </div>
  );
}

export function LandingFooter() {
  const reduceMotion = useReducedMotion();
  return (
    <footer className="overflow-hidden pt-10 text-white">
      <div className="lp-wrap">
        <div className="grid gap-12 md:grid-cols-[1.1fr_2.4fr]">
          <div>
            <div className="flex items-start gap-4">
              <Logo className="h-10 w-10" />
              <p className="max-w-[210px] text-[16px] font-medium leading-[1.35]">
                The food you grew up with, wherever you live now
              </p>
            </div>
            <dl className="mt-8 flex gap-10 text-[14px] text-white/65">
              <div>
                <dt>Lagos</dt>
                <dd className="mt-1 text-[22px] font-medium tabular-nums tracking-[-0.02em] text-white">
                  <CityTime timeZone="Africa/Lagos" />
                </dd>
              </div>
              <div>
                <dt>London</dt>
                <dd className="mt-1 text-[22px] font-medium tabular-nums tracking-[-0.02em] text-white">
                  <CityTime timeZone="Europe/London" />
                </dd>
              </div>
            </dl>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 md:grid-cols-4">
            <LinkGroup title="Order">
              {ORDER_LINKS.map(({ label, link }) => (
                <li key={label}>
                  <Link {...link} className={linkClass}>
                    {label}
                  </Link>
                </li>
              ))}
            </LinkGroup>
            <LinkGroup title="Explore">
              {EXPLORE_LINKS.map(({ label, hash }) => (
                <li key={label}>
                  <a href={hash} className={linkClass}>
                    {label}
                  </a>
                </li>
              ))}
            </LinkGroup>
            <LinkGroup title="Partners">
              {PARTNER_LINKS.map(({ label, link }) => (
                <li key={label}>
                  <Link {...link} className={linkClass}>
                    {label}
                  </Link>
                </li>
              ))}
            </LinkGroup>
            <LinkGroup title="Account">
              <li>
                <Link {...SIGN_UP} className={linkClass}>
                  Create an account
                </Link>
              </li>
              <li>
                <Link {...SIGN_IN} className={linkClass}>
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/help" className={linkClass}>
                  Help
                </Link>
              </li>
            </LinkGroup>
          </nav>
        </div>
        <div className="mt-16 flex items-center justify-between gap-4 text-[14px] text-white/65 md:mt-24">
          <p>© {new Date().getFullYear()} NaijaEats</p>
          <a href="#top" className={linkClass}>
            Back to top
          </a>
        </div>
      </div>

      {/* Wordmark: SVG so it always fills the width exactly. Decorative. */}
      <motion.div
        aria-hidden="true"
        className="mx-auto mt-4 max-w-[1600px] px-4 sm:px-6"
        initial={reduceMotion ? false : "hidden"}
        whileInView="shown"
        viewport={{ once: true, amount: 0.15 }}
      >
        <svg viewBox="0 0 1000 178" className="block w-full select-none overflow-hidden">
          <motion.text
            x="0"
            y="190"
            textLength="1000"
            lengthAdjust="spacingAndGlyphs"
            fontSize="222"
            fontWeight="700"
            className="font-display"
            fill="#fff"
            variants={{ hidden: { y: 150 }, shown: { y: 0 } }}
            transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1] }}
          >
            Naija<tspan fill="var(--primary)">Eats</tspan>
          </motion.text>
        </svg>
      </motion.div>
    </footer>
  );
}
