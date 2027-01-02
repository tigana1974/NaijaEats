import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, linkOptions } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarHeart,
  Check,
  Landmark,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
  Users,
  Wallet,
} from "@/components/icons";
import { CravingPit } from "@/components/motion/CravingPit";
import { useTypedPlaceholder } from "@/components/motion/useTypedPlaceholder";
import { Logo } from "@/components/naija/Logo";
import chefAmaka from "@/assets/auth/chef-amaka.webp";
import vendor from "@/assets/auth/vendor-kwame.webp";
import avatarRahim from "@/assets/avatar-rahim.jpg";
import avatarSade from "@/assets/avatar-sade.jpg";
import avatarTunde from "@/assets/avatar-tunde.jpg";
import { DotIcon } from "./DotIcon";
import { formatPrice, type LandingDish } from "./landing-dishes";
import { useLandingSearch } from "./LandingSearch";
import { BUTTON, Kicker, PARTNER_LINKS, SIGN_IN, SIGN_UP, SOFT_BUTTON, Title } from "./parts";

const section = "lp-wrap scroll-mt-16 py-20 md:py-28";

/* ── A slow line of dishes ── */

const CLASSICS = [
  "Party jollof",
  "Suya",
  "Egusi",
  "Pounded yam",
  "Pepper soup",
  "Ofada rice",
  "Moi moi",
  "Puff puff",
  "Asun",
];

export function ClassicsLine() {
  return (
    <div className="lp-wrap pb-10 md:pb-14">
      <div className="lp-line">
        {[0, 1].map((loop) => (
          <div key={loop} aria-hidden={loop > 0} className="lp-line-track">
            {CLASSICS.map((dish) => (
              <span
                key={dish}
                className="whitespace-nowrap text-[21px] font-semibold tracking-[-0.03em] text-white/70 md:text-[24px]"
              >
                {dish}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Everything inside ── */

const FEATURES = [
  {
    icon: Sparkles,
    name: "Xora",
    copy: "Not sure what to eat? Our food assistant helps you decide.",
  },
  {
    icon: Wallet,
    name: "Wallet",
    copy: "Top up, pay and send money. Every payment needs your PIN.",
  },
  { icon: Users, name: "Split the bill", copy: "Share a link and let friends pay their part." },
  {
    icon: MessageCircle,
    name: "Kitchen chat",
    copy: "Ask about spice, portions or a special request.",
  },
  { icon: MapPin, name: "Live tracking", copy: "See your rider on the map, all the way home." },
  {
    icon: CalendarHeart,
    name: "Meal plans",
    copy: "Pick dishes and days, then order the week at once.",
  },
];
const SCATTER = [
  "",
  "translate-y-6",
  "-translate-y-2",
  "translate-y-2",
  "translate-y-10",
  "translate-y-1",
];

export function FeaturesSection() {
  return (
    <section id="features" className={section}>
      <Title>Everything dinner needs</Title>
      <div className="mt-8 grid items-center gap-10 md:mt-12 md:grid-cols-[1.05fr_0.95fr] md:gap-16">
        <div className="grid grid-cols-3 gap-4 md:gap-8">
          {FEATURES.map(({ name, icon }, index) => (
            <DotIcon key={name} icon={icon} className={SCATTER[index]} />
          ))}
        </div>
        <dl className="grid gap-x-8 gap-y-7 pt-6 sm:grid-cols-2 md:pt-0">
          {FEATURES.map(({ name, copy }) => (
            <div key={name} data-reveal>
              <dt className="text-[18px] font-medium tracking-[-0.02em] text-white">{name}</dt>
              <dd className="mt-1.5 text-[15px] leading-[1.6] text-white/70">{copy}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ── Three moments, drawn in code ── */

function Bubble({ children, mine, delay }: { children: ReactNode; mine?: boolean; delay: number }) {
  return (
    <p
      data-reveal
      style={{ transitionDelay: `${delay}ms` }}
      className={`w-fit max-w-[84%] rounded-[14px] px-3.5 py-2.5 text-[13px] leading-snug ${mine ? "ml-auto rounded-br-[4px] bg-primary font-medium text-primary-foreground" : "rounded-bl-[4px] bg-white/[0.09] text-white"}`}
    >
      {children}
    </p>
  );
}

const SHARES = [
  { name: "Sade", photo: avatarSade },
  { name: "Tunde", photo: avatarTunde },
  { name: "Rahim", photo: avatarRahim },
];

const MOMENTS = [
  {
    title: "Talk to whoever is cooking",
    copy: "Ask for more pepper, less salt or an extra portion before the pot comes off the fire.",
    action: "Browse kitchens",
    link: linkOptions({ to: "/restaurants" }),
    picture: (
      <div className="lp-panel flex h-full flex-col justify-end gap-2.5 p-5">
        <Bubble mine delay={100}>
          Can you make the egusi extra spicy?
        </Bubble>
        <Bubble delay={350}>Of course. Ata rodo or dry pepper?</Bubble>
        <Bubble mine delay={600}>
          Ata rodo, plenty of it
        </Bubble>
        <Bubble delay={850}>Done. It's on the fire now.</Bubble>
      </div>
    ),
  },
  {
    title: "Agree a price with your chef",
    copy: "Send an offer for the day. They can accept it or come back with their own price.",
    action: "Find a chef",
    link: linkOptions({ to: "/chefs" }),
    picture: (
      <div className="relative h-full">
        <img
          src={chefAmaka}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover object-top"
        />
        <div className="absolute inset-x-3 bottom-3 rounded-[10px] bg-background/90 p-3.5">
          <p className="flex justify-between text-[13px] text-white/70">
            Your offer <span className="tabular-nums line-through">₦60,000</span>
          </p>
          <p className="mt-1 flex justify-between text-[15px] font-semibold text-white">
            Chef's price <span className="tabular-nums">₦75,000</span>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-center text-[13px] font-semibold">
            <span className="rounded-[7px] bg-white/10 py-2 text-white">Reply</span>
            <span className="rounded-[7px] bg-primary py-2 text-primary-foreground">Accept</span>
          </div>
        </div>
      </div>
    ),
  },
  {
    title: "Split it without the chasing",
    copy: "Everyone gets a link and pays their share. The money lands in your wallet.",
    action: "Open a wallet",
    link: SIGN_UP,
    picture: (
      <div className="lp-panel flex h-full flex-col justify-center gap-2.5 p-5">
        {SHARES.map(({ name, photo }, i) => (
          <div
            key={name}
            data-reveal
            style={{ transitionDelay: `${150 + i * 200}ms` }}
            className="flex items-center gap-3 rounded-[10px] bg-white/[0.07] p-2.5 pr-3.5"
          >
            <img
              src={photo}
              alt=""
              loading="lazy"
              className="h-10 w-10 rounded-full object-cover"
            />
            <span className="text-[14px] font-semibold text-white">{name}</span>
            <span className="ml-auto flex items-center gap-1.5 text-[13px] tabular-nums text-white/75">
              ₦4,500 <Check className="h-4 w-4 text-primary" />
            </span>
          </div>
        ))}
        <p className="mt-2 flex justify-between px-1 text-[14px] font-medium text-white">
          In your wallet{" "}
          <span className="whitespace-nowrap tabular-nums text-primary">+ ₦13,500</span>
        </p>
      </div>
    ),
  },
];

export function MomentsSection() {
  return (
    <section id="wallet" className={section}>
      <Title className="text-center">Built around people, not just plates</Title>
      <div className="mt-10 grid gap-10 md:mt-14 md:grid-cols-3 md:gap-5">
        {MOMENTS.map((item) => (
          <article key={item.title} data-reveal>
            <div aria-hidden="true" className="h-[300px] overflow-hidden rounded-[14px]">
              {item.picture}
            </div>
            <h3 className="mt-5 text-[19px] font-medium tracking-[-0.02em] text-white">
              {item.title}
            </h3>
            <p className="mt-1.5 text-[15px] leading-[1.55] text-white/70">{item.copy}</p>
            <Link {...item.link} className="lp-more mt-2">
              {item.action} <span aria-hidden="true">→</span>
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ── Real dishes from approved vendors ── */

export function DishesSection({ dishes }: { dishes: LandingDish[] }) {
  if (dishes.length < 4) return null;
  return (
    <section id="dishes" className="scroll-mt-16 overflow-hidden py-14 md:py-20">
      <div className="lp-wrap text-center">
        <Kicker>On the menu</Kicker>
        <Title>Ready when you are</Title>
      </div>
      <div className="lp-menu-line mt-10 flex w-max md:mt-14">
        {[...dishes, ...dishes].map((dish, i) => {
          const copy = i >= dishes.length;
          return (
            <Link
              key={`${dish.id}-${i}`}
              to="/vendor/$slug"
              params={{ slug: dish.vendors.slug }}
              aria-hidden={copy || undefined}
              tabIndex={copy ? -1 : undefined}
              className="relative mr-4 block aspect-[4/5] w-[220px] overflow-hidden rounded-[14px] sm:w-[260px]"
            >
              <img
                src={dish.image_url ?? undefined}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-4 pt-14">
                <span className="block truncate text-[15px] font-semibold text-white">
                  {dish.name}
                </span>
                <span className="mt-0.5 flex justify-between gap-3 text-[13px] text-white/80">
                  <span className="truncate">{dish.vendors.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatPrice(dish)}</span>
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/* ── For vendors, chefs and riders ── */

const EARN_STEPS = [
  ["List", "Add your dishes, prices and opening hours."],
  ["Cook", "Orders and messages arrive in one place."],
  ["Withdraw", "Send your earnings to your own bank."],
];

const PARTNER_POINTS = [
  [
    "Your menu online",
    "Live orders as they come in",
    "One shop or several",
    "Pause sales any time",
  ],
  ["Set your hourly rate", "Accept, decline or name a price", "Choose your own dates"],
  ["List your whole shop", "Customers can message you", "Switch items off when they run out"],
  ["Go online when you like", "Pickups near you", "See what every trip pays"],
];
const PARTNER_ACTIONS = ["Open your kitchen", "Take bookings", "List your shop", "Start riding"];

export function PartnersSection() {
  return (
    <section id="for-vendors" className={section}>
      <div className="grid items-center gap-12 md:grid-cols-[1.1fr_0.9fr] md:gap-16">
        <div>
          <Kicker>For food businesses</Kicker>
          <Title>Your food deserves a bigger table</Title>
          <p data-reveal className="mt-5 max-w-[480px] text-[16px] leading-[1.6] text-white/70">
            Reach people who have been looking for exactly what you cook. We take a commission on
            each sale and the rest is yours to withdraw.
          </p>
          <ol className="mt-8 grid gap-5 sm:grid-cols-3">
            {EARN_STEPS.map(([title, copy]) => (
              <li key={title} data-reveal>
                <h3 className="text-[16px] font-medium text-white">{title}</h3>
                <p className="mt-1 text-[14px] leading-[1.55] text-white/65">{copy}</p>
              </li>
            ))}
          </ol>
        </div>
        <div data-reveal aria-hidden="true" className="relative">
          <img
            src={vendor}
            alt=""
            loading="lazy"
            className="aspect-[5/6] w-full rounded-[14px] object-cover md:aspect-[4/5]"
          />
          <div className="lp-window absolute inset-x-4 bottom-4 p-4">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-primary">
              <Landmark className="h-4 w-4" /> Example payout
            </p>
            <p className="mt-2 flex items-end justify-between gap-3">
              <span className="text-[28px] font-medium leading-none tracking-[-0.04em] text-white">
                ₦86,400
              </span>
              <span className="text-[13px] text-white/65">To your bank</span>
            </p>
          </div>
        </div>
      </div>

      <div className="mt-14 grid gap-4 sm:grid-cols-2 md:mt-20 xl:grid-cols-4">
        {PARTNER_LINKS.map(({ label, link }, i) => (
          <article
            key={label}
            data-reveal
            className={`flex flex-col rounded-[14px] p-6 ${i === 0 ? "lp-frame" : "lp-panel"}`}
          >
            <h3 className="text-[26px] font-medium tracking-[-0.035em] text-white">{label}</h3>
            <ul className="mb-7 mt-5 flex-1 space-y-2.5">
              {PARTNER_POINTS[i].map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-[14.5px] leading-[1.5] text-white/75"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  {point}
                </li>
              ))}
            </ul>
            <Link {...link} className={i === 0 ? BUTTON : SOFT_BUTTON}>
              {PARTNER_ACTIONS[i]}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ── Search, with a pile of cravings ── */

const CRAVINGS = [
  "Jollof",
  "Suya",
  "Egusi",
  "Pounded yam",
  "Pepper soup",
  "Puff puff",
  "Moi moi",
  "Ofada",
  "Asun",
  "Plantain",
  "Ata rodo",
  "Chin chin",
];
const SEARCHES = ["Smoky party jollof", "Beef suya", "A chef for Saturday", "Yam and palm oil"];

export function CravingSection() {
  const search = useLandingSearch();
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useTypedPlaceholder(input, SEARCHES);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    search(query.trim());
  };

  return (
    <section className="px-3 py-10 md:px-10">
      <div
        data-reveal
        className="lp-frame mx-auto max-w-[1160px] overflow-hidden rounded-[16px] px-5 pt-14 md:px-14 md:pt-20"
      >
        <h2 className="mx-auto max-w-[640px] text-balance text-center text-[clamp(29px,3.8vw,42px)] font-medium leading-[1.1] tracking-[-0.035em] text-white">
          What are you craving?
        </h2>
        <form
          onSubmit={submit}
          className="lp-search mx-auto mt-8 flex h-14 max-w-[520px] items-center gap-3 rounded-[10px] bg-background pl-4 pr-1.5"
        >
          <Search className="h-5 w-5 shrink-0 text-primary" />
          <input
            ref={input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search dishes, chefs and groceries"
            placeholder="Jollof, suya, chefs, yam"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[16px] font-medium text-white outline-none placeholder:text-white/60"
          />
          <button
            type="submit"
            aria-label="Search"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[7px] bg-white text-black transition-opacity hover:opacity-90"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>
        <div className="mt-8 pb-1">
          <CravingPit cravings={CRAVINGS} onPick={search} />
        </div>
      </div>
    </section>
  );
}

/* ── Questions ── */

const QUESTIONS = [
  {
    q: "What can I order on NaijaEats?",
    a: "Meals from restaurants, African groceries, and meal plans for the week. You can also book a private chef for an event.",
  },
  {
    q: "Where does NaijaEats work?",
    a: "In Nigeria and the UK. Set your delivery address and you will see the kitchens, chefs and shops that serve you.",
  },
  {
    q: "What happens if my order is cancelled?",
    a: "If you paid from your wallet, the money goes back to your wallet as soon as the order is cancelled.",
  },
  {
    q: "How do vendors get paid?",
    a: "Each sale is added to your earnings after our commission. You can withdraw to your own bank account from the earnings page.",
  },
  {
    q: "Does it cost anything to join?",
    a: "No. Creating an account is free, and you see the full price of an order before you pay.",
  },
];

export function QuestionsSection() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section
      id="faq"
      className="lp-wrap grid scroll-mt-16 gap-8 py-20 md:grid-cols-[0.8fr_1.2fr] md:gap-16 md:py-28"
    >
      <Title>Good questions</Title>
      <div className="grid gap-2">
        {QUESTIONS.map(({ q, a }, index) => {
          const on = open === index;
          return (
            <div
              key={q}
              data-reveal
              className={`rounded-[14px] px-5 ${on ? "bg-white/[0.08]" : "bg-white/[0.04]"}`}
            >
              <h3>
                <button
                  type="button"
                  aria-expanded={on}
                  aria-controls={`answer-${index}`}
                  onClick={() => setOpen(on ? null : index)}
                  className="flex w-full items-center justify-between gap-5 py-5 text-left text-[17px] font-medium tracking-[-0.015em] text-white md:text-[18px]"
                >
                  {q}
                  <span aria-hidden="true" className={`lp-plus ${on ? "is-open" : ""}`} />
                </button>
              </h3>
              <div id={`answer-${index}`} className={`lp-fold ${on ? "is-open" : ""}`}>
                <div className="min-h-0 overflow-hidden">
                  <p className="max-w-[620px] pb-6 text-[15px] leading-[1.65] text-white/70">{a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ── Last word ── */

export function ClosingSection() {
  return (
    <section className="relative overflow-hidden px-5 pb-24 pt-12 text-center md:pb-36 md:pt-16">
      <div className="lp-mark-glow mx-auto grid h-52 w-52 place-items-center md:h-72 md:w-72">
        <Logo className="h-24 w-24 md:h-32 md:w-32" />
      </div>
      <h2
        data-reveal
        className="mx-auto max-w-[820px] text-balance text-[clamp(36px,5.4vw,62px)] font-medium leading-[1.04] tracking-[-0.045em] text-white"
      >
        Come hungry. We'll handle the rest
      </h2>
      <div data-reveal className="mt-9 flex flex-wrap items-center justify-center gap-3">
        <Link {...SIGN_UP} className={BUTTON}>
          Start ordering
        </Link>
        <Link {...SIGN_IN} className={SOFT_BUTTON}>
          Sign in
        </Link>
      </div>
    </section>
  );
}
