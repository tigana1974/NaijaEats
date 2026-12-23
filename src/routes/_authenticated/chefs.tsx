import { createFileRoute } from "@tanstack/react-router";
import { VendorBrowse } from "@/components/naija/VendorBrowse";

export const Route = createFileRoute("/_authenticated/chefs")({
  component: ChefsPage,
});

function ChefsPage() {
  return (
    <VendorBrowse
      type="chef"
      title="Chefs"
      topTitle="Featured Chefs"
      moreTitle="More Chefs"
      noun="chefs"
    />
  );
}
