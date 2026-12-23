import { haversineM, type LatLng } from "@/lib/geo";

/** Flat delivery fee added to every order. Vendors with free delivery absorb it. */
export const standardDeliveryFee = (currency: string) => (currency === "GBP" ? 3.5 : 1500);

const defaultRadiusKm = (type: string | null | undefined) =>
  type === "grocery" ? 12 : type === "chef" ? 25 : 10;

type VendorReach = {
  type?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  delivery_radius_km?: number | null;
};

/**
 * The distance and the vendor's limit when an address is too far; otherwise null.
 * Vendors without coordinates are left alone rather than blocked on a guess.
 */
export function outOfRange(vendor: VendorReach, point: LatLng | null | undefined) {
  if (!point) return null;
  if (typeof vendor.latitude !== "number" || typeof vendor.longitude !== "number") return null;
  const km = haversineM(point, [vendor.latitude, vendor.longitude]) / 1000;
  const radius = Number(vendor.delivery_radius_km) || defaultRadiusKm(vendor.type);
  return km > radius ? { km, radius } : null;
}
