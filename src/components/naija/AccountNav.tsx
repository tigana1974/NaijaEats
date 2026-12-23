import { Link } from "@tanstack/react-router";
import { CreditCard, HelpCircle, MapPin, Settings, User } from "@/components/icons";

const SECTIONS = [
  { to: "/personal-info", label: "Personal info", Icon: User },
  { to: "/addresses", label: "Addresses", Icon: MapPin },
  { to: "/payment-methods", label: "Payment methods", Icon: CreditCard },
  { to: "/settings", label: "Settings", Icon: Settings },
  { to: "/help", label: "Help", Icon: HelpCircle },
] as const;

export const isAccountSection = (pathname: string) =>
  SECTIONS.some((section) => section.to === pathname);

/**
 * Desktop side menu for the account pages, so moving between them is one click
 * instead of going back to the profile each time. Phones keep the Back link.
 */
export function AccountNav() {
  return (
    <nav aria-label="Account" className="hidden self-start lg:sticky lg:top-24 lg:block">
      <Link
        to="/account"
        className="block px-3 font-display text-2xl font-semibold tracking-tight transition hover:text-[var(--brand-clay)]"
      >
        Profile
      </Link>
      <ul className="mt-4 space-y-1">
        {SECTIONS.map(({ to, label, Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
              activeProps={{
                className: "!bg-card !text-foreground shadow-card",
                "aria-current": "page",
              }}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
