import { createFileRoute } from "@tanstack/react-router";
import { VendorBrowse } from "@/components/naija/VendorBrowse";

export const Route = createFileRoute("/_authenticated/groceries")({
  component: GroceriesPage,
});

function GroceriesPage() {
  return (
    <VendorBrowse
      type="grocery"
      title="Groceries"
      topTitle="Top Stores"
      moreTitle="More Stores"
      noun="stores"
    />
  );
}
