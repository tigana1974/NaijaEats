import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, Search, X } from "@/components/icons";
import { Logo } from "@/components/naija/Logo";
import { useLandingSearch } from "./LandingSearch";
import { EXPLORE_LINKS, ORDER_LINKS, PARTNER_LINKS, SIGN_IN, SIGN_UP } from "./parts";

type Item = { label: string; detail: string; link?: LinkProps; hash?: string };
const MENUS: { label: string; items: Item[] }[] = [
  { label: "Order", items: ORDER_LINKS },
  { label: "Explore", items: EXPLORE_LINKS },
  { label: "Partners", items: PARTNER_LINKS },
];

function Go({
  item,
  ...rest
}: {
  item: Item;
  className: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return item.hash ? <a href={item.hash} {...rest} /> : <Link {...item.link} {...rest} />;
}

export function LandingHeader() {
  const search = useLandingSearch();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const branded = scrolled || open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 120);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menu && !open) return;
    const away = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      setOpen(false);
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", escape);
    };
  }, [menu, open]);

  useEffect(() => {
    if (!open) return;
    const { style } = document.documentElement;
    // The full-screen menu is for small screens: a rotated tablet must not stay locked.
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    style.overflow = "hidden";
    wide.addEventListener("change", onWide);
    return () => {
      style.overflow = "";
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  const link =
    "flex min-h-11 items-center gap-1.5 rounded-[8px] px-3 text-[14px] font-medium text-white/85 transition-colors hover:text-white";

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 pt-[env(safe-area-inset-top)] text-white ${open ? "z-[91]" : "z-50"}`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-background via-background/85 to-transparent transition-opacity duration-300 ${scrolled && !open ? "opacity-100" : "opacity-0"}`}
        />
        <div className={`lp-fold relative ${branded ? "" : "is-open"}`}>
          <div className="min-h-0 overflow-hidden">
            <Link
              {...SIGN_UP}
              tabIndex={branded ? -1 : 0}
              className="lp-notice flex h-9 items-center justify-center gap-2 px-4 text-[12.5px] font-medium text-white"
            >
              <span className="truncate">Free to join. See the full price before you pay</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          </div>
        </div>

        <div className="relative flex h-16 items-center justify-between px-5 md:px-10">
          <nav ref={nav} aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {MENUS.map((group, index) => {
              const on = menu === group.label;
              return (
                <div key={group.label} className={`relative ${index ? "" : "-ml-3"}`}>
                  <button
                    type="button"
                    aria-expanded={on}
                    onClick={() => setMenu(on ? null : group.label)}
                    className={link}
                  >
                    {group.label}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${on ? "rotate-180" : ""}`}
                    />
                  </button>
                  {on && (
                    <div className="lp-menu-in lp-window absolute left-0 top-12 w-[280px] p-2">
                      {group.items.map((item) => (
                        <Go
                          key={item.label}
                          item={item}
                          onClick={() => setMenu(null)}
                          className="block rounded-[8px] px-3 py-2.5 transition-colors hover:bg-white/[0.07]"
                        >
                          <span className="block text-[14px] font-semibold text-white">
                            {item.label}
                          </span>
                          <span className="mt-0.5 block text-[12.5px] text-white/60">
                            {item.detail}
                          </span>
                        </Go>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <a
            href="#top"
            onClick={() => setOpen(false)}
            aria-label="NaijaEats home"
            tabIndex={branded ? 0 : -1}
            className={`flex items-center gap-2 transition-opacity duration-300 lg:absolute lg:left-1/2 lg:-translate-x-1/2 ${branded ? "opacity-100" : "pointer-events-none opacity-0"}`}
          >
            <Logo className="h-8 w-8" />
            <span className="text-[19px] font-semibold tracking-[-0.04em]">NaijaEats</span>
          </a>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                search();
              }}
              aria-label="Search NaijaEats"
              className="grid h-11 w-11 place-items-center rounded-[8px] text-white/85 transition-colors hover:text-white"
            >
              <Search className="h-5 w-5" />
            </button>
            <Link {...SIGN_IN} className={`${link} max-sm:hidden`}>
              Sign in
            </Link>
            <Link
              {...SIGN_UP}
              className="lp-soft-button inline-flex h-10 items-center rounded-[8px] px-4 text-[14px] font-semibold text-white"
            >
              Join free
            </Link>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              className="-mr-2 grid h-11 w-11 place-items-center lg:hidden"
            >
              {open ? (
                <X className="h-6 w-6" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                  className="h-6 w-6"
                >
                  <path d="M21 8.5H3M21 15.5H10" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {open && (
        <nav
          aria-label="Menu"
          className="lp-menu-in fixed inset-0 z-[90] overflow-y-auto bg-background px-5 pb-[max(env(safe-area-inset-bottom),2rem)] pt-[calc(5rem+env(safe-area-inset-top))] lg:hidden"
        >
          {MENUS.map((group) => (
            <section key={group.label} className="mb-7">
              <p className="mb-1 text-[13px] font-medium text-white/60">{group.label}</p>
              {group.items.map((item) => (
                <Go
                  key={item.label}
                  item={item}
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center justify-between text-[25px] font-medium tracking-[-0.03em] text-white active:opacity-60"
                >
                  {item.label}
                  <ArrowRight className="h-5 w-5 text-primary" />
                </Go>
              ))}
            </section>
          ))}
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              {...SIGN_IN}
              className="lp-soft-button grid h-12 place-items-center rounded-[8px] text-[15px] font-semibold text-white"
            >
              Sign in
            </Link>
            <Link
              {...SIGN_UP}
              className="grid h-12 place-items-center rounded-[8px] bg-primary text-[15px] font-semibold text-primary-foreground"
            >
              Join free
            </Link>
          </div>
        </nav>
      )}
    </>
  );
}
