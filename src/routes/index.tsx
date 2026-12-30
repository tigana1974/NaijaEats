import { useEffect, type CSSProperties } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingSearchProvider } from "@/components/landing/LandingSearch";
import {
  ChefsSection,
  ClosingSection,
  CravingSection,
  DishesSection,
  PartnersSection,
  QuestionsSection,
  StepsSection,
  ToolkitSection,
  WalletSection,
} from "@/components/landing/LandingSections";
import { landingDishesQuery } from "@/components/landing/landing-dishes";
import { PlateStory } from "@/components/motion/PlateStory";
import { useLandingMotion } from "@/components/motion/useLandingMotion";
import { InstallAppCard, INSTALL_PROMPT_CAPTURE } from "@/components/naija/InstallAppCard";
import { LandingFooter } from "@/components/naija/LandingFooter";
import { homeForRole, type AppRole } from "@/hooks/useMyRole";
import { endOpening } from "@/hooks/useTheme";
import { supabase } from "@/integrations/supabase/client";

/** Where a signed-in person belongs, or null for visitors. */
async function signedInHome() {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) return null;
    const { data: roleRows } = await supabase.from("user_roles").select("role").eq("user_id", uid);
    const roles = ((roleRows ?? []) as { role: AppRole }[]).map((r) => r.role);
    const role = (["admin", "vendor", "rider"] as const).find((r) => roles.includes(r));
    return homeForRole(role ?? "customer");
  } catch {
    // Offline or similar: the landing page still works.
    return null;
  }
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Naija Eats: The Home of African & Authentic Food, Delivered" },
      {
        name: "description",
        content:
          "Order from chefs, African & Caribbean restaurants, and ethnic grocers. Cooked with culture, delivered fresh.",
      },
      { property: "og:title", content: "Naija Eats: Cooked with Culture, Delivered Fresh" },
      {
        property: "og:description",
        content:
          "The food ecosystem for African & authentic cuisine. Chefs, restaurants, and groceries.",
      },
    ],
    scripts: [{ children: INSTALL_PROMPT_CAPTURE }],
  }),
  // Signed-in people skip the marketing site. This covers links to "/" inside
  // the app; a fresh launch arrives already rendered, so Index checks again.
  beforeLoad: async () => {
    const to = await signedInHome();
    if (to) throw redirect({ to, replace: true });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(landingDishesQuery),
  component: Index,
});

/** Headings on this page use Space Grotesk; the rest of the app stays Montserrat. */
const LANDING_FONT = {
  "--font-display": '"Space Grotesk", "Montserrat", system-ui, sans-serif',
} as CSSProperties;

function Index() {
  useLandingMotion();
  const navigate = useNavigate();
  // Seeded from the loader so the browser's first render matches the server's.
  const { data: dishes } = useQuery({ ...landingDishesQuery, initialData: Route.useLoaderData() });

  useEffect(() => {
    void (async () => {
      const to = await signedInHome();
      if (to) await navigate({ to, replace: true });
      endOpening();
    })();
  }, [navigate]);

  return (
    <div
      style={LANDING_FONT}
      className="min-h-screen overflow-x-clip bg-white text-[#171417] selection:bg-[#e34a2f]/20"
    >
      <LandingSearchProvider>
        <LandingHeader />
        <main>
          <LandingHero dishes={dishes} />
          <CravingSection />
          <PlateStory />
          <StepsSection />
          <DishesSection dishes={dishes} />
          <ChefsSection />
          <PartnersSection />
          <WalletSection />
          <ToolkitSection />
          <QuestionsSection />
          <ClosingSection />
        </main>
      </LandingSearchProvider>
      <LandingFooter />
      <InstallAppCard />
    </div>
  );
}
