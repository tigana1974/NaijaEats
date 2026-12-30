import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Search, X } from "@/components/icons";
import { Logo } from "@/components/naija/Logo";
import { useLandingSearch } from "./LandingSearch";
import { container } from "./shared";

const NAV = [
  { label: "Dishes", href: "#dishes" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Chefs", href: "#chefs" },
  { label: "Wallet", href: "#wallet" },
  { label: "For vendors", href: "#for-vendors" },
];

const MENU = [
  {
    label: "Order",
    items: [
      { label: "Restaurants", detail: "Kitchens cooking near you", to: "/restaurants" },
      { label: "Groceries", detail: "Yam, ata rodo and pantry staples", to: "/groceries" },
    ],
  },
  {
    label: "Plan",
    items: [
      { label: "Private chefs", detail: "Someone to cook for your guests", to: "/chefs" },
      { label: "Meal plans", detail: "A week of dinners in one order", to: "/book" },
    ],
  },
] as const;

/** Two bars, the upper one longer. */
function MenuBars() {
  return (
    <span aria-hidden="true" className="flex w-6 flex-col items-end gap-[7px]">
      <span className="h-0.5 w-6 rounded-full bg-current" />
      <span className="h-0.5 w-4 rounded-full bg-current" />
    </span>
  );
}

export function LandingHeader() {
  const search = useLandingSearch();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 12);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const { body } = document;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    // The menu is phone-only: a rotated tablet should not stay locked.
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    body.style.overflow = "hidden";
    // Also pauses smooth scrolling: see useLandingMotion.
    body.setAttribute("data-scroll-locked", "1");
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      body.style.overflow = "";
      body.removeAttribute("data-scroll-locked");
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  const link =
    "rounded-full px-4 py-2 text-[14px] font-semibold tracking-tight text-[#5c5856] transition-colors duration-150 hover:bg-[#171417]/5 hover:text-[#171417]";

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow] duration-200 ${
          open || scrolled ? "bg-[#f4f2ef] shadow-[0_10px_30px_-24px_rgba(23,20,23,0.6)]" : ""
        }`}
      >
        <div className={`${container} flex h-16 items-center justify-between`}>
          <a href="#top" className="flex items-center gap-2" aria-label="NaijaEats home">
            <Logo className="h-9 w-9" />
            <span className="font-display text-[19px] font-semibold tracking-tight">
              Naija<span className="text-[#e34a2f]">Eats</span>
            </span>
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} className={link}>
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                search();
              }}
              aria-label="Search NaijaEats"
              className="grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-[#171417]/5"
            >
              <Search className="h-5 w-5" />
            </button>
            <Link to="/auth" search={{ mode: "signin" }} className={`hidden sm:block ${link}`}>
              Sign in
            </Link>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="inline-flex h-10 items-center rounded-full bg-[#171417] px-5 text-[14px] font-semibold tracking-tight text-white transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-[0.97]"
            >
              Join<span className="hidden sm:inline">&nbsp;NaijaEats</span>
            </Link>
            <button
              type="button"
              onClick={() => setOpen((now) => !now)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              className="grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-[#171417]/5 lg:hidden"
            >
              {open ? <X className="h-6 w-6" /> : <MenuBars />}
            </button>
          </div>
        </div>
      </header>

      {open && (
        <nav
          aria-label="Menu"
          data-lenis-prevent
          className="page-enter fixed inset-x-0 bottom-0 top-[calc(4rem+env(safe-area-inset-top))] z-[90] flex flex-col overflow-y-auto bg-[#f4f2ef] px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-6 lg:hidden"
        >
          <div className="space-y-8">
            {MENU.map((group) => (
              <section key={group.label}>
                <p className="text-[13px] font-semibold text-[#6d6662]">{group.label}</p>
                {group.items.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="flex items-center justify-between gap-4 py-3 active:opacity-70"
                  >
                    <span>
                      <span className="block font-display text-[30px] font-medium leading-none tracking-tight">
                        {item.label}
                      </span>
                      <span className="mt-1.5 block text-[14px] text-[#6d6662]">{item.detail}</span>
                    </span>
                    <ArrowUpRight className="h-5 w-5 shrink-0 text-[#e34a2f]" />
                  </Link>
                ))}
              </section>
            ))}
          </div>
          <div className="mt-auto grid grid-cols-2 gap-3 pt-10">
            <Link
              to="/auth"
              search={{ mode: "signin" }}
              className="grid h-12 place-items-center rounded-full bg-white text-[15px] font-semibold shadow-card"
            >
              Sign in
            </Link>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="grid h-12 place-items-center rounded-full bg-[#171417] text-[15px] font-semibold text-white"
            >
              Join NaijaEats
            </Link>
          </div>
        </nav>
      )}
    </>
  );
}
