import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarHeart,
  Check,
  ChefHat,
  ShoppingBasket,
  Store,
} from "@/components/icons";
import { TravelGlobe } from "@/components/motion/TravelGlobe";
import chefAmaka from "@/assets/chef-amaka.jpg";
import { dishJollof } from "@/assets/landing-images";
import { formatPrice, type LandingDish } from "./landing-dishes";
import { container, primaryButton } from "./shared";

const STAGES = ["Accepted", "Cooking", "On the way", "Delivered"];
const REACHED = 2;

/** The order screen, drawn in code. An illustration, not live data. */
function OrderShowcase() {
  return (
    <div
      role="img"
      aria-label="Example of an order being tracked in NaijaEats"
      className="relative mx-auto w-full max-w-[380px] pb-10 pt-11 sm:max-w-[520px] sm:pb-6"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-72 w-72 rounded-full bg-[#e34a2f]/25 blur-[90px]" />

      <div className="relative overflow-hidden rounded-[20px] bg-[#17120f] p-4 text-white shadow-[0_24px_70px_-24px_rgba(0,0,0,0.55)] sm:p-6">
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#e34a2f]/20 blur-[80px]" />
        <div className="relative flex items-center gap-3">
          <img src={chefAmaka} alt="" className="h-11 w-11 rounded-full object-cover object-top" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold tracking-tight">
              Smoky jollof and chicken
            </p>
            <p className="text-[12px] text-white/60">Two plates, extra pepper</p>
          </div>
          <span className="rounded-full bg-[#f0bd43]/15 px-3 py-1.5 text-[12px] font-semibold tabular-nums text-[#f5cd68]">
            12 min
          </span>
        </div>

        <img
          src={dishJollof}
          alt=""
          fetchPriority="high"
          className="relative mt-4 h-40 w-full rounded-2xl object-cover sm:h-52"
        />

        <div className="relative mt-5 grid grid-cols-4 gap-2 pb-14 sm:pb-3 sm:pr-40">
          {STAGES.map((stage, i) => (
            <div key={stage}>
              <span
                className={`block h-1.5 rounded-full ${i <= REACHED ? "bg-[#e34a2f]" : "bg-white/15"} ${i === REACHED ? "animate-pulse" : ""}`}
              />
              <span
                className={`mt-2 block text-[11px] font-medium leading-tight ${i <= REACHED ? "text-white/85" : "text-white/50"}`}
              >
                {stage}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="landing-float absolute left-0 top-0 flex items-center gap-2.5 rounded-2xl bg-white p-2.5 pr-4 shadow-[0_16px_44px_-16px_rgba(0,0,0,0.35)] sm:-left-6 sm:p-3 sm:pr-5">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#e34a2f]/10 text-[#c23a20]">
          <ChefHat className="h-[18px] w-[18px]" />
        </span>
        <span>
          <span className="block text-[13px] font-semibold tracking-tight">From the kitchen</span>
          <span className="block text-[12px] text-[#6d6662]">Extra pepper, noted.</span>
        </span>
      </div>

      <div className="landing-float landing-float-late absolute bottom-0 right-0 w-[148px] overflow-hidden rounded-2xl bg-[#241a15] p-3.5 text-white shadow-[0_16px_44px_-14px_rgba(0,0,0,0.6)] sm:-bottom-2 sm:-right-6 sm:w-44 sm:p-4">
        <div className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-[#e34a2f]/40 blur-[30px]" />
        <p className="relative text-[11px] font-medium text-white/60">Your wallet</p>
        <p className="relative mt-1 text-[19px] font-semibold tabular-nums tracking-tight sm:text-[21px]">
          ₦24,500
        </p>
        <p className="relative mt-0.5 text-[11px] text-emerald-300">+ ₦5,000 from Ada</p>
      </div>
    </div>
  );
}

/** Real dishes from approved vendors, drifting past. Hidden until there are enough. */
function MenuRail({ dishes }: { dishes: LandingDish[] }) {
  if (dishes.length < 3) return null;
  const shown = dishes.slice(0, 8);

  return (
    <div className="mt-10 w-full max-w-[540px]">
      <p className="flex items-center gap-2 pb-2 text-[13px] font-semibold text-[#c23a20]">
        <span className="h-2 w-2 animate-pulse rounded-full bg-[#e34a2f]" />
        On the menu now
      </p>
      <div className="-my-3 overflow-hidden py-3 [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]">
        <div className="landing-rail flex w-max">
          {[...shown, ...shown].map((dish, i) => (
            <Link
              key={`${dish.id}-${i}`}
              to="/vendor/$slug"
              params={{ slug: dish.vendors.slug }}
              aria-hidden={i >= shown.length || undefined}
              tabIndex={i >= shown.length ? -1 : undefined}
              className="mr-2.5 flex w-[236px] shrink-0 items-center gap-3 rounded-2xl bg-white p-2 pr-3.5 shadow-card"
            >
              <img
                src={dish.image_url ?? undefined}
                alt=""
                className="h-11 w-11 shrink-0 rounded-xl object-cover"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{dish.name}</span>
                <span className="block truncate text-[12px] text-[#6d6662]">
                  {dish.vendors.name}
                </span>
              </span>
              <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[#c23a20]">
                {formatPrice(dish)}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

const WAYS = [
  {
    title: "Restaurants",
    copy: "Order tonight's dinner from kitchens near you.",
    to: "/restaurants",
    Icon: Store,
  },
  {
    title: "Private chefs",
    copy: "Book someone to cook for your party or event.",
    to: "/chefs",
    Icon: ChefHat,
  },
  {
    title: "African groceries",
    copy: "Yam, palm oil, ata rodo and the rest of the pantry.",
    to: "/groceries",
    Icon: ShoppingBasket,
  },
  {
    title: "Meal plans",
    copy: "Pick your dishes and days, then order them together.",
    to: "/book",
    Icon: CalendarHeart,
  },
] as const;

export function LandingHero({ dishes }: { dishes: LandingDish[] }) {
  return (
    <section id="top" className="relative overflow-hidden bg-[#f4f2ef]">
      <TravelGlobe className="pointer-events-none absolute right-[-45%] top-10 h-[620px] w-[150%] opacity-50 sm:right-[-20%] sm:w-full lg:right-[-8%] lg:top-2 lg:h-[760px] lg:w-[66%] lg:opacity-100" />

      <div
        className={`${container} relative grid items-center gap-14 pb-20 pt-[calc(6rem+env(safe-area-inset-top))] md:pt-28 lg:grid-cols-[1fr_0.95fr] lg:pb-24 lg:pt-[7.5rem]`}
      >
        <div className="min-w-0">
          <h1 className="max-w-[620px] text-balance font-display text-[44px] font-semibold leading-[1.04] tracking-[-0.035em] md:text-[64px]">
            The food you miss, <span className="text-[#e34a2f]">at your door.</span>
          </h1>
          <p className="mt-6 max-w-[500px] text-pretty text-[17px] leading-relaxed text-[#4d4a48] md:text-[19px]">
            Order from African kitchens, book a private chef, and stock up on the groceries your
            corner shop never has.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link to="/auth" search={{ mode: "signup" }} className={primaryButton}>
              Start ordering <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/auth"
              search={{ mode: "signin" }}
              className="inline-flex h-12 items-center rounded-full bg-white px-7 text-[15px] font-semibold tracking-tight shadow-card transition-[scale] duration-150 active:scale-[0.98]"
            >
              Sign in
            </Link>
          </div>
          <MenuRail dishes={dishes} />
          <p className="mt-7 flex items-center gap-2 text-[14px] text-[#6d6662]">
            <Check className="h-4 w-4 text-[#c23a20]" /> Free to join, in Nigeria and the UK
          </p>
        </div>
        <OrderShowcase />
      </div>

      <div className="relative bg-[#17120f] text-white">
        <div
          className={`${container} grid grid-cols-2 gap-x-4 gap-y-2 py-6 lg:grid-cols-4 lg:py-9`}
        >
          {WAYS.map(({ title, copy, to, Icon }) => (
            <Link
              key={to}
              to={to}
              className="group -mx-2 rounded-2xl p-3 transition-colors duration-150 hover:bg-white/[0.06] md:p-4"
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.08] text-[#ff9a7a]">
                <Icon className="h-5 w-5" />
              </span>
              <span className="mt-4 flex items-center gap-1.5 text-[15px] font-semibold tracking-tight">
                {title}
                <ArrowRight className="h-4 w-4 text-[#ff9a7a] opacity-0 transition-[opacity,translate] duration-150 group-hover:translate-x-1 group-hover:opacity-100" />
              </span>
              <span className="mt-1.5 block max-w-[230px] text-[13px] leading-normal text-white/65">
                {copy}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
