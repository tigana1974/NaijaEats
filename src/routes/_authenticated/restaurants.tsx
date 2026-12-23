import { createFileRoute } from "@tanstack/react-router";
import { VendorBrowse } from "@/components/naija/VendorBrowse";

export const Route = createFileRoute("/_authenticated/restaurants")({
  component: RestaurantsPage,
});

function RestaurantsPage() {
  return (
    <VendorBrowse
      type="restaurant"
      title="Restaurants"
      topTitle="Top Restaurants"
      moreTitle="More Restaurants"
      noun="restaurants"
    />
  );
}
