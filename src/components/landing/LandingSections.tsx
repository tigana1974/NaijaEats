import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bike,
  CalendarHeart,
  Check,
  ChefHat,
  ChevronDown,
  MapPin,
  MessageCircle,
  Search,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Store,
  Truck,
  Wallet,
} from "@/components/icons";
import { CardDeck } from "@/components/motion/CardDeck";
import { CountUp } from "@/components/motion/CountUp";
import { CravingPit } from "@/components/motion/CravingPit";
import { GatherLines } from "@/components/motion/GatherLines";
import { useTypedPlaceholder } from "@/components/motion/useTypedPlaceholder";
import { Logo } from "@/components/naija/Logo";
import { illusChef } from "@/assets/landing-images";
import { formatPrice, type LandingDish } from "./landing-dishes";
import { useLandingSearch } from "./LandingSearch";
import { container, Eyebrow, IconTile, Title } from "./shared";

const spacing = "py-20 lg:py-28";

const CRAVINGS = [
  "Party jollof",
  "Suya",
  "Egusi",
  "Pounded yam",
  "Pepper soup",
  "Puff puff",
  "Moi moi",
  "Ofada rice",
  "Asun",
  "Plantain",
  "Ata rodo",
];

const SEARCH_EXAMPLES = [
  "Smoky party jollof",
  "Beef suya with extra yaji",
  "Egusi and pounded yam",
  "A chef for Saturday",
  "Fresh ata rodo and yam",
];

export function CravingSection() {
  const search = useLandingSearch();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useTypedPlaceholder(inputRef, SEARCH_EXAMPLES);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    search(query.trim());
  };

  return (
    <section className="bg-white">
      <div className={`${container} ${spacing} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}>
        <div>
          <Title className="!mt-0">What are you craving?</Title>
          <p className="mt-4 max-w-[400px] text-[16px] leading-relaxed text-[#6d6662]">
            Search a dish, a chef or an ingredient, or pick one from the pile.
          </p>
        </div>
        <div>
          <form
            onSubmit={submit}
            className="mb-6 flex h-14 items-center gap-3 rounded-full bg-[#f4f2ef] pl-5 pr-1.5 transition-[background-color,box-shadow] duration-150 focus-within:bg-white focus-within:shadow-float"
          >
            <Search className="h-5 w-5 shrink-0 text-[#c23a20]" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search dishes, chefs and groceries"
              placeholder="Jollof, suya, chefs, yam"
              className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#6d6662]"
            />
            <button
              type="submit"
              className="h-11 shrink-0 rounded-full bg-[#171417] px-5 text-[14px] font-semibold text-white"
            >
              Search
            </button>
          </form>
          <CravingPit cravings={CRAVINGS} onPick={search} />
        </div>
      </div>
    </section>
  );
}

type DeckCard = { title: string; copy: string; Icon: typeof Search };

/** Cards that stack on top of each other as the page scrolls. */
function StickyDeck({ cards }: { cards: DeckCard[] }) {
  return (
    <div data-deck className="mx-auto mt-12 max-w-[860px] pb-5">
      {cards.map(({ title, copy, Icon }, i) => (
        <article
          key={title}
          className="sticky mb-5 flex min-h-[220px] flex-col justify-between gap-10 rounded-[20px] bg-white p-6 shadow-[0_18px_48px_-26px_rgba(23,20,23,0.42)] md:p-8"
          style={{ top: `calc(5.5rem + env(safe-area-inset-top) + ${i * 12}px)`, zIndex: i + 1 }}
        >
          <IconTile>
            <Icon className="h-[22px] w-[22px]" />
          </IconTile>
          <div>
            <h3 className="font-display text-[22px] font-semibold leading-snug tracking-tight md:text-[26px]">
              {title}
            </h3>
            <p className="mt-2 max-w-[600px] text-pretty text-[15px] leading-relaxed text-[#6d6662] md:text-[16px]">
              {copy}
            </p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function StepsSection() {
  return (
    <section id="how-it-works" className="bg-[#fbfaf8]">
      <div className={`${container} ${spacing}`}>
        <div className="max-w-[640px]">
          <Eyebrow>How it works</Eyebrow>
          <Title>From craving to your door in three steps.</Title>
        </div>
        <StickyDeck
          cards={[
            {
              title: "Choose what you want",
              copy: "Browse kitchens, chefs and grocers in your area. Prices and delivery fees show before you order.",
              Icon: Search,
            },
            {
              title: "Pay your way",
              copy: "Order from your NaijaEats wallet, or split the bill and let your friends send their share.",
              Icon: ShoppingBag,
            },
            {
              title: "Follow it home",
              copy: "Watch your order go from accepted, to cooking, to on the way, with the rider on the map.",
              Icon: Truck,
            },
          ]}
        />
      </div>
    </section>
  );
}

export function DishesSection({ dishes }: { dishes: LandingDish[] }) {
  if (dishes.length === 0) return null;
  return (
    <section id="dishes" className="bg-white">
      <div className={`${container} ${spacing}`}>
        <Title className="!mt-0">Straight from the kitchen</Title>
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
          {dishes.slice(0, 4).map((dish) => (
            <Link
              key={dish.id}
              to="/vendor/$slug"
              params={{ slug: dish.vendors.slug }}
              className="group min-w-0"
            >
              <span className="block aspect-[4/5] overflow-hidden rounded-[20px] bg-[#f4f2ef]">
                <img
                  src={dish.image_url ?? undefined}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </span>
              <span className="mt-4 block truncate text-[15px] font-semibold tracking-tight">
                {dish.name}
              </span>
              <span className="mt-1 flex justify-between gap-3 text-[13px] text-[#6d6662]">
                <span className="truncate">{dish.vendors.name}</span>
                <span className="shrink-0 font-semibold tabular-nums text-[#c23a20]">
                  {formatPrice(dish)}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ChefsSection() {
  return (
    <section id="chefs" className="bg-[#f4f2ef]">
      <div className={`${container} ${spacing} grid items-center gap-12 lg:grid-cols-2 lg:gap-16`}>
        <img
          src={illusChef}
          alt="A chef plating a Nigerian dish"
          loading="lazy"
          className="order-2 h-[380px] w-full rounded-[20px] object-cover shadow-float lg:order-1 lg:h-[480px]"
        />
        <div className="order-1 lg:order-2">
          <Eyebrow>Private chefs</Eyebrow>
          <Title>Bring the chef home. Stay with your guests.</Title>
          <ul className="mt-8 grid gap-4">
            {[
              "Pick a date, a start time and how many hours you need.",
              "Send an offer. The chef can accept it or suggest another price.",
              "Talk through the menu, the spice and the numbers in chat.",
            ].map((line) => (
              <li key={line} className="flex gap-3 text-[16px] leading-relaxed text-[#4d4a48]">
                <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#e34a2f]/12 text-[#c23a20]">
                  <Check className="h-3 w-3" />
                </span>
                {line}
              </li>
            ))}
          </ul>
          <Link
            to="/chefs"
            className="mt-9 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-[#c23a20]"
          >
            Find a chef <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

const PARTNERS = [
  {
    role: "restaurant",
    title: "Restaurants",
    copy: "Put your menu online, take orders and see what sells, for one shop or several.",
    action: "Open your kitchen",
    Icon: Store,
  },
  {
    role: "chef",
    title: "Chefs",
    copy: "Set your hourly rate, choose your bookings and agree the price before the day.",
    action: "Take bookings",
    Icon: ChefHat,
  },
  {
    role: "grocery",
    title: "Grocers",
    copy: "Reach people looking for the yam, stockfish and spices they grew up with.",
    action: "List your shop",
    Icon: ShoppingBasket,
  },
  {
    role: "rider",
    title: "Riders",
    copy: "Go online when it suits you, pick up nearby orders and track what you earn.",
    action: "Start riding",
    Icon: Bike,
  },
] as const;

export function PartnersSection() {
  return (
    <section id="for-vendors" className="bg-white">
      <div
        className={`${container} ${spacing} grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]`}
      >
        <div>
          <Eyebrow>For food businesses</Eyebrow>
          <Title>Your food deserves a bigger table.</Title>
          <p className="mt-4 max-w-[440px] text-[16px] leading-relaxed text-[#6d6662]">
            Orders, customer messages and earnings in one place, with withdrawals to your own bank.
          </p>
        </div>
        <CardDeck label="Ways to work with NaijaEats">
          {PARTNERS.map(({ role, title, copy, action, Icon }) => (
            <article
              key={role}
              className="flex h-full min-h-[320px] flex-col rounded-[20px] bg-white p-7 md:p-8"
            >
              <IconTile>
                <Icon className="h-[22px] w-[22px]" />
              </IconTile>
              <h3 className="mt-auto pt-8 font-display text-[28px] font-semibold tracking-tight">
                {title}
              </h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#6d6662]">{copy}</p>
              <Link
                to="/auth"
                search={{ mode: "signup", role }}
                className="mt-4 inline-flex min-h-11 items-center gap-2 self-start text-[15px] font-semibold text-[#c23a20]"
              >
                {action} <ArrowRight className="h-4 w-4" />
              </Link>
            </article>
          ))}
        </CardDeck>
      </div>
    </section>
  );
}

const naira = (value: number) => value.toLocaleString("en-GB");

export function WalletSection() {
  const cardRef = useRef<HTMLDivElement>(null);
  const [paid, setPaid] = useState(false);

  // A friend's share lands as the card comes into view.
  useEffect(() => {
    if (!cardRef.current) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        setPaid(true);
      },
      { threshold: 0.8 },
    );
    io.observe(cardRef.current);
    return () => io.disconnect();
  }, []);

  return (
    <section id="wallet" className="bg-[#fbfaf8]">
      <div className={`${container} ${spacing} grid items-center gap-14 lg:grid-cols-2`}>
        <div>
          <Eyebrow>NaijaEats wallet</Eyebrow>
          <Title>One bill, five friends, no awkward chasing.</Title>
          <p className="mt-4 max-w-[460px] text-[16px] leading-relaxed text-[#6d6662]">
            Split an order with a link and each share lands in your wallet. Every payment is
            protected by your PIN.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            {["Top up", "Split a bill", "Send money", "Request money"].map((item) => (
              <span
                key={item}
                className="rounded-full bg-white px-4 py-2.5 text-[14px] font-semibold tracking-tight text-[#4d4a48] shadow-card"
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        <div
          ref={cardRef}
          role="img"
          aria-label="Example wallet: Ada pays ₦5,000 and the balance becomes ₦24,500"
          className="relative mx-auto w-full max-w-[440px]"
        >
          <div className="pointer-events-none absolute -right-8 -top-10 h-52 w-52 rounded-full bg-[#e34a2f]/20 blur-[70px]" />
          <div className="relative overflow-hidden rounded-[20px] bg-[#17120f] p-7 pb-12 text-white shadow-[0_24px_70px_-24px_rgba(0,0,0,0.55)] sm:p-8 sm:pb-14">
            <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#e34a2f]/35 blur-[80px]" />
            <div className="relative flex items-center justify-between text-white/65">
              <p className="text-[14px] font-medium">Balance</p>
              <Wallet className="h-5 w-5" />
            </div>
            <p className="relative mt-3 text-[42px] font-semibold leading-none tracking-tight">
              <span className="mr-1 align-top text-[24px] font-normal text-white/70">₦</span>
              <CountUp value={paid ? 24500 : 19500} format={naira} />
            </p>
            <div className="relative mt-8 flex items-center justify-between">
              <span className="text-[14px] text-white/65">Friday night order</span>
              <Logo className="h-8 w-8" />
            </div>
          </div>
          <div
            className={`relative mx-5 -mt-6 flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-float transition-[opacity,translate] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${
              paid ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
            }`}
          >
            <span>
              <span className="block text-[14px] font-semibold tracking-tight">
                Ada paid their share
              </span>
              <span className="block text-[12px] text-[#6d6662]">Split bill, just now</span>
            </span>
            <span className="text-[14px] font-semibold tabular-nums text-emerald-700">
              + ₦5,000
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ToolkitSection() {
  return (
    <section className="bg-[#f4f2ef]">
      <div className={`${container} ${spacing}`}>
        <div className="max-w-[650px]">
          <Title className="!mt-0">More than a takeaway app.</Title>
          <p className="mt-4 text-[16px] leading-relaxed text-[#6d6662]">
            The small things that make it easier to eat the way you like.
          </p>
        </div>
        <StickyDeck
          cards={[
            {
              title: "Plan the week",
              copy: "Choose your dishes and the days you want them, then place the whole plan as one order.",
              Icon: CalendarHeart,
            },
            {
              title: "Talk to the kitchen",
              copy: "Ask about spice, portions or a special request, and pay for extras inside the chat.",
              Icon: MessageCircle,
            },
            {
              title: "Ask Xora",
              copy: "Not sure what to eat? Our food assistant helps you find something that fits.",
              Icon: Sparkles,
            },
            {
              title: "Order for someone else",
              copy: "Save more than one address and send dinner to family without retyping a thing.",
              Icon: MapPin,
            },
          ]}
        />
      </div>
    </section>
  );
}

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
    <section className="bg-[#fbfaf8]">
      <div className={`${container} ${spacing}`}>
        <Title className="!mt-0 text-center">Good questions</Title>
        <div className="mx-auto mt-10 flex max-w-[760px] flex-col gap-3">
          {QUESTIONS.map(({ q, a }, i) => {
            const isOpen = open === i;
            return (
              <div key={q} className="rounded-[20px] bg-white shadow-card">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`answer-${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex min-h-16 w-full items-center justify-between gap-4 px-6 py-4 text-left text-[16px] font-semibold tracking-tight"
                  >
                    {q}
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#6d6662] transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                </h3>
                <div
                  id={`answer-${i}`}
                  inert={!isOpen}
                  className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                >
                  <p className="overflow-hidden px-6 text-[15px] leading-relaxed text-[#6d6662]">
                    {a}
                    <span aria-hidden="true" className="block h-5" />
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ClosingSection() {
  return (
    <section className="bg-white px-4 py-16 md:px-6 md:py-20">
      <div className="relative mx-auto max-w-[1180px] overflow-hidden rounded-[20px] bg-[#17120f] px-6 py-20 text-center text-white md:px-16 md:py-24">
        <GatherLines className="pointer-events-none absolute inset-0 h-full w-full [mask-image:linear-gradient(to_right,black,transparent_34%,transparent_66%,black)]" />
        <div className="relative">
          <Logo className="mx-auto h-14 w-14" />
          <h2 className="mx-auto mt-6 max-w-[680px] text-balance font-display text-[36px] font-semibold leading-[1.08] tracking-[-0.035em] text-white md:text-[52px]">
            Come hungry. We'll handle the rest.
          </h2>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="mt-9 inline-flex h-13 items-center gap-2 rounded-full bg-white px-8 text-[15px] font-semibold tracking-tight text-[#171417] transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-[0.98]"
          >
            Start ordering <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
