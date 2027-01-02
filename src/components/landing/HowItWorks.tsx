import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";
import {
  Bike,
  Check,
  ChefHat,
  Lock,
  MapPin,
  MessageCircle,
  Search,
  ShoppingBag,
  Users,
  Wallet,
} from "@/components/icons";
import { Kicker, Title } from "./parts";

const STEPS = [
  {
    title: "Tell us what you're craving",
    copy: "Search a dish, a kitchen or an ingredient. You see prices and delivery fees before you order.",
  },
  {
    title: "Have it your way",
    copy: "Choose your extras and leave a note for the kitchen, so the pepper is just right.",
  },
  {
    title: "Pay, or share the bill",
    copy: "Pay from your wallet with your PIN, or send friends a link so everyone covers their part.",
  },
  {
    title: "Follow it home",
    copy: "Watch it go from the kitchen to the rider to your door, with the rider on the map.",
  },
];

function Row({
  icon: Icon,
  name,
  note,
  delay,
}: {
  icon: ElementType;
  name: string;
  note: string;
  delay: number;
}) {
  return (
    <div
      className="lp-row flex items-center gap-2.5 rounded-[8px] bg-white/[0.06] px-3 py-3"
      style={{ animationDelay: `${delay}ms` }}
    >
      <Icon className="h-4 w-4 shrink-0 text-primary" />
      <span className="text-[13px] font-semibold text-white">{name}</span>
      <span className="ml-auto text-[12px] tabular-nums text-white/60">{note}</span>
    </div>
  );
}

function Head({ chip, note, live }: { chip: string; note: string; live?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="inline-flex items-center gap-2 rounded-[6px] bg-white/[0.08] px-2.5 py-1.5 text-[12px] font-semibold text-white">
        {live && <span className="lp-live h-1.5 w-1.5 rounded-full bg-primary" />}
        {chip}
      </span>
      <span className="text-[12px] text-white/60">{note}</span>
    </div>
  );
}

const FOUND = [
  { name: "Smoky party jollof", from: "With chicken", image: "/landing/dish1.jpg" },
  { name: "Jollof and grilled chicken", from: "Family tray", image: "/landing/dish4.jpg" },
  { name: "Seafood fried rice", from: "Prawns and peppers", image: "/landing/categories/rice.png" },
];

/** Drawn in code to explain each step. Illustrations, not live data. */
const SCENES: ReactNode[] = [
  <>
    <Head chip="Search" note="Near you" />
    <div className="mt-4 flex h-11 items-center gap-2.5 rounded-[8px] bg-white/[0.08] px-3 text-[14px] font-medium text-white">
      <Search className="h-4 w-4 text-primary" /> jollof
      <span className="lp-live -ml-1.5 h-4 w-px bg-primary" />
    </div>
    <div className="mt-3 space-y-2">
      {FOUND.map(({ name, from, image }, i) => (
        <div
          key={name}
          className="lp-row flex items-center gap-3 rounded-[8px] bg-white/[0.06] p-2"
          style={{ animationDelay: `${250 + i * 150}ms` }}
        >
          <img src={image} alt="" className="h-13 w-13 rounded-[6px] object-cover" />
          <span>
            <span className="block text-[13px] font-semibold text-white">{name}</span>
            <span className="block text-[12px] text-white/60">{from}</span>
          </span>
        </div>
      ))}
    </div>
  </>,
  <>
    <Head chip="Your order" note="2 plates" />
    <img
      src="/landing/dish1.jpg"
      alt=""
      className="lp-row mt-4 h-36 w-full rounded-[8px] object-cover"
    />
    <div className="mt-3 space-y-2">
      <Row icon={Check} name="Extra chicken" note="Added" delay={300} />
      <Row icon={Check} name="Fried plantain" note="Added" delay={450} />
      <Row icon={MessageCircle} name="Plenty pepper, please" note="Note" delay={600} />
    </div>
  </>,
  <>
    <Head chip="Checkout" note="Friday dinner" />
    <p
      className="lp-row mt-6 text-center text-[13px] text-white/60"
      style={{ animationDelay: "150ms" }}
    >
      Your share
    </p>
    <p
      className="lp-row mt-1 text-center text-[36px] font-medium leading-none tracking-[-0.04em] text-white"
      style={{ animationDelay: "200ms" }}
    >
      ₦4,500
    </p>
    <div className="mt-6 space-y-2">
      <Row icon={Users} name="Ada" note="Paid" delay={350} />
      <Row icon={Users} name="Tobi" note="Paid" delay={500} />
      <Row icon={Wallet} name="You, from your wallet" note="Enter PIN" delay={650} />
    </div>
    <div
      className="lp-row mt-3 flex h-11 items-center justify-center gap-2 rounded-[8px] bg-primary text-[14px] font-semibold text-primary-foreground"
      style={{ animationDelay: "850ms" }}
    >
      <Lock className="h-4 w-4" /> Pay ₦4,500
    </div>
  </>,
  <>
    <Head chip="On the way" note="12 min" live />
    <div className="lp-row relative mt-4 h-40 overflow-hidden rounded-[8px] bg-white/[0.05]">
      <svg
        viewBox="0 0 340 160"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <g stroke="#fff" strokeOpacity="0.09" strokeWidth="9" fill="none">
          <path d="M-10 46H350M-10 118H350M86-10V170M206-10V170M290-10V170" />
        </g>
        <path
          d="M42 118H206V46H300"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="1"
          className="lp-route"
        />
      </svg>
      <span className="absolute left-[calc(12%-16px)] top-[calc(74%-16px)] grid h-8 w-8 place-items-center rounded-full bg-[#2a1610] text-primary">
        <ChefHat className="h-4 w-4" />
      </span>
      <span className="absolute left-[calc(88%-16px)] top-[calc(29%-16px)] grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground">
        <MapPin className="h-4 w-4" />
      </span>
    </div>
    <div className="mt-3 space-y-2">
      <Row icon={Check} name="Accepted" note="18:04" delay={250} />
      <Row icon={ShoppingBag} name="Cooked and packed" note="18:31" delay={400} />
      <Row icon={Bike} name="With your rider" note="Now" delay={550} />
    </div>
  </>,
];

/** Four steps that play by themselves while on screen; tap one to go there. */
export function HowItWorks() {
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    const watch = new IntersectionObserver(
      (entries) => setVisible(entries[entries.length - 1].isIntersecting),
      { threshold: 0.25 },
    );
    watch.observe(host.current);
    return () => watch.disconnect();
  }, []);

  return (
    <section id="how-it-works" className="lp-wrap relative z-10 scroll-mt-16 pb-20 pt-10 md:pb-28">
      <div className="text-center">
        <Kicker>How it works</Kicker>
        <Title>From craving to your door</Title>
      </div>
      <div
        ref={host}
        className="mt-10 grid items-center gap-8 md:mt-14 md:grid-cols-[0.82fr_1.18fr] md:gap-14"
      >
        <ol data-reveal className="order-2 md:order-1">
          {STEPS.map((item, index) => {
            const on = step === index;
            const last = index === STEPS.length - 1;
            return (
              <li key={item.title} className="relative flex gap-4 pb-6 last:pb-0 md:gap-5">
                {!last && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-[13px] top-8 w-px bg-white/[0.12]"
                  />
                )}
                {on && (
                  <span
                    aria-hidden="true"
                    onAnimationEnd={() => setStep((index + 1) % STEPS.length)}
                    className={`lp-step-fill absolute left-[13px] top-8 w-px bg-primary ${last ? "h-10 opacity-0" : "bottom-0"}`}
                    style={{ animationPlayState: visible ? "running" : "paused" }}
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`relative mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold tabular-nums transition-colors duration-500 ${on ? "bg-primary text-primary-foreground" : "bg-[#2b2321] text-white/70"}`}
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    aria-expanded={on}
                    onClick={() => setStep(index)}
                    className={`w-full py-1 text-left text-[19px] font-medium tracking-[-0.02em] transition-colors duration-500 md:text-[21px] ${on ? "text-white" : "text-white/55 hover:text-white/80"}`}
                  >
                    {item.title}
                  </button>
                  <div className={`lp-fold ${on ? "is-open" : ""}`}>
                    <p className="min-h-0 overflow-hidden text-[15px] leading-[1.6] text-white/70 md:max-w-[380px]">
                      <span className="block pt-1.5">{item.copy}</span>
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <div data-reveal className="order-1 md:order-2">
          <div
            aria-hidden="true"
            className="lp-panel relative grid min-h-[440px] place-items-center overflow-hidden rounded-[14px] p-4 md:min-h-[490px]"
          >
            {SCENES.map((scene, index) => (
              <div
                key={index}
                className={`lp-scene col-start-1 row-start-1 w-full max-w-[390px] ${step === index ? "is-on" : ""}`}
              >
                <div className="lp-window p-4">{scene}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
