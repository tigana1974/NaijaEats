import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUp } from "@/components/icons";
import { Logo } from "@/components/naija/Logo";

const linkClass =
  "inline-block py-2 text-[15px] font-medium text-[#6d6662] transition-colors duration-150 hover:text-[#171417] focus-visible:text-[#171417]";

/** Local time in a city. Filled in after mount so server and browser markup match. */
function CityTime({
  city,
  country,
  timeZone,
}: {
  city: string;
  country: string;
  timeZone: string;
}) {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const format = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    });
    const tick = () => setTime(format.format(new Date()));
    tick();
    const id = window.setInterval(tick, 10_000);
    return () => window.clearInterval(id);
  }, [timeZone]);

  return (
    <div>
      <dt className="text-sm text-[#6d6662]">
        {city}, {country}
      </dt>
      <dd className="mt-1 min-h-9 font-display text-3xl font-medium tabular-nums">
        {time}
      </dd>
    </div>
  );
}

function LinkGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="font-body text-sm font-semibold text-[#171417]">{title}</h3>
      <ul className="mt-3">{children}</ul>
    </div>
  );
}

export function LandingFooter() {
  const reduceMotion = useReducedMotion();

  return (
    <footer className="overflow-hidden bg-[#f4f2ef] text-[#171417]">
      <div className="mx-auto max-w-[1180px] px-4 pt-16 md:px-6 md:pt-24">
        <div className="grid gap-14 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
          <div>
            <Logo className="h-11 w-11" />
            <p className="mt-7 max-w-md text-balance font-display text-3xl font-semibold leading-[1.15] tracking-tight sm:text-[2.75rem]">
              The food you grew up with, wherever you live now.
            </p>
            <dl className="mt-10 flex gap-12">
              <CityTime city="Lagos" country="Nigeria" timeZone="Africa/Lagos" />
              <CityTime city="London" country="UK" timeZone="Europe/London" />
            </dl>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3">
            <LinkGroup title="Order">
              <li>
                <Link to="/restaurants" className={linkClass}>
                  Restaurants
                </Link>
              </li>
              <li>
                <Link to="/groceries" className={linkClass}>
                  Groceries
                </Link>
              </li>
              <li>
                <Link to="/chefs" className={linkClass}>
                  Private chefs
                </Link>
              </li>
              <li>
                <Link to="/book" className={linkClass}>
                  Meal plans
                </Link>
              </li>
            </LinkGroup>
            <LinkGroup title="Join as a">
              <li>
                <Link
                  to="/auth"
                  search={{ mode: "signup", role: "restaurant" }}
                  className={linkClass}
                >
                  Restaurant
                </Link>
              </li>
              <li>
                <Link to="/auth" search={{ mode: "signup", role: "chef" }} className={linkClass}>
                  Chef
                </Link>
              </li>
              <li>
                <Link to="/auth" search={{ mode: "signup", role: "grocery" }} className={linkClass}>
                  Grocer
                </Link>
              </li>
              <li>
                <Link to="/auth" search={{ mode: "signup", role: "rider" }} className={linkClass}>
                  Rider
                </Link>
              </li>
            </LinkGroup>
            <LinkGroup title="Account">
              <li>
                <Link to="/auth" search={{ mode: "signin" }} className={linkClass}>
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/auth" search={{ mode: "signup" }} className={linkClass}>
                  Sign up
                </Link>
              </li>
              <li>
                <a href="#how-it-works" className={linkClass}>
                  How it works
                </a>
              </li>
              <li>
                <Link to="/help" className={linkClass}>
                  Help
                </Link>
              </li>
            </LinkGroup>
          </nav>
        </div>

        <div className="mt-16 flex items-center justify-between gap-6 text-sm text-[#6d6662] sm:mt-24">
          <span>© {new Date().getFullYear()} NaijaEats</span>
          <a
            href="#top"
            className="inline-flex min-h-11 items-center gap-3 font-medium text-[#171417] transition-transform duration-150 active:scale-[0.97]"
          >
            Back to top
            <span className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-card">
              <ArrowUp className="h-[18px] w-[18px]" />
            </span>
          </a>
        </div>
      </div>

      {/* Wordmark: SVG so it always fills the width exactly. Decorative. */}
      <motion.div
        aria-hidden="true"
        className="mx-auto mt-4 max-w-[1600px] px-4 sm:mt-6 sm:px-6"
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
            fontWeight="800"
            className="font-display"
            fill="#171417"
            variants={{ hidden: { y: 150 }, shown: { y: 0 } }}
            transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1] }}
          >
            Naija<tspan fill="#e34a2f">Eats</tspan>
          </motion.text>
        </svg>
      </motion.div>
    </footer>
  );
}
