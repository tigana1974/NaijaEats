import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/hooks/useCart";
import { useDeliveryLocation } from "@/hooks/useDeliveryLocation";
import { refreshWallet, walletPayOrder } from "@/lib/wallet";
import { geocodeAddress } from "@/lib/geo";
import { outOfRange, standardDeliveryFee } from "@/lib/delivery";
import { celebrate } from "@/components/motion/celebrate";

type CouponKind = "flat" | "percent" | "free_delivery";
type AppliedCoupon = {
  code: string;
  kind: CouponKind;
  value: number; // flat: currency units off, percent: 0-100, free_delivery: unused
  label: string;
};

const COUPONS: Record<string, Omit<AppliedCoupon, "code">> = {
  WELCOME500: { kind: "flat", value: 500, label: "₦500 off your first order" },
  NAIJA10: { kind: "percent", value: 10, label: "10% off subtotal" },
  FREEDEL: { kind: "free_delivery", value: 0, label: "Free delivery" },
};

/**
 * Everything checkout knows and does: address, coupon, timing, totals, range
 * checks and payment. Shared by the cart page (phones) and the cart drawer
 * (desktop) so the two can never charge differently.
 */
export function useCheckout() {
  const navigate = useNavigate();
  const { carts, setQuantity, removeItem, clearVendorCart } = useCart();

  const { location } = useDeliveryLocation();
  const [address, setAddress] = useState("");
  const [selectedAddressId, setSelectedAddressId] = useState<string>("custom");
  const [note, setNote] = useState("");
  const [placing, setPlacing] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduleTime, setScheduleTime] = useState("");

  const { data: addresses } = useQuery({
    queryKey: ["my-addresses-for-checkout"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("addresses")
        .select("*")
        .order("is_default", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Fetch real vendor logos & cover images for the vendors in the cart so we
  // can show the shop's own branding instead of a generic Store icon.
  const vendorIds = Object.keys(carts);
  const { data: vendorMeta } = useQuery({
    queryKey: ["cart-vendor-meta", vendorIds.join(",")],
    enabled: vendorIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("vendors")
        .select(
          "id, logo_url, cover_image_url, offers_free_delivery, type, latitude, longitude, delivery_radius_km",
        )
        .in("id", vendorIds);
      const byId: Record<
        string,
        {
          logo_url: string | null;
          cover_image_url: string | null;
          offers_free_delivery: boolean;
          type?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          delivery_radius_km?: number | null;
        }
      > = {};
      for (const v of data ?? []) {
        byId[v.id] = {
          logo_url: v.logo_url,
          cover_image_url: v.cover_image_url,
          offers_free_delivery: v.offers_free_delivery,
          type: (v as any).type ?? null,
          latitude: (v as any).latitude ?? null,
          longitude: (v as any).longitude ?? null,
          delivery_radius_km: (v as any).delivery_radius_km ?? null,
        };
      }
      return byId;
    },
    staleTime: 5 * 60 * 1000,
  });

  const formatAddress = (a: any) =>
    [a.line1, a.line2, a.city, a.postcode].filter(Boolean).join(", ");

  // Start on the address the customer is already browsing for, else their default.
  const preselected = useRef(false);
  useEffect(() => {
    if (preselected.current || !addresses?.length) return;
    preselected.current = true;
    if (address.trim()) return;
    const match = addresses.find((a) => a.id === location?.addressId) ?? addresses[0];
    setSelectedAddressId(match.id);
  }, [addresses, address, location?.addressId]);

  const selectedAddress = (addresses ?? []).find((a: any) => a.id === selectedAddressId);

  const resolvedAddress =
    selectedAddressId === "custom" ? address.trim() : formatAddress(selectedAddress ?? {});

  const vendorCarts = Object.values(carts);

  /* ─── Can these vendors actually reach this address? ─── */

  // Where we're delivering, as coordinates: the saved address if it has them,
  // otherwise geocode whatever was typed. Cached per address string.
  const { data: deliveryPoint } = useQuery({
    queryKey: ["cart-delivery-point", resolvedAddress, selectedAddressId],
    enabled: resolvedAddress.length > 4,
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<[number, number] | null> => {
      if (
        selectedAddress &&
        typeof selectedAddress.latitude === "number" &&
        typeof selectedAddress.longitude === "number"
      ) {
        return [selectedAddress.latitude, selectedAddress.longitude];
      }
      const countryCode = selectedAddress?.country === "UK" ? "gb" : "ng";
      return geocodeAddress(resolvedAddress, countryCode);
    },
  });

  const outOfRangeVendors = vendorCarts.flatMap((cart) => {
    const far = outOfRange(vendorMeta?.[cart.vendorId] ?? {}, deliveryPoint);
    return far ? [{ cart, ...far }] : [];
  });

  // Aggregate summary across every vendor in the cart
  const primaryCurrency = vendorCarts[0]?.currency ?? "NGN";
  const symbol = (c: string) => (c === "GBP" ? "£" : "₦");
  const fmtWith = (n: number, c: string) => `${symbol(c)}${Number(n).toLocaleString()}`;

  const grandSubtotal = vendorCarts.reduce(
    (s, c) => s + c.items.reduce((si, i) => si + i.price * i.quantity, 0),
    0,
  );

  const grandDelivery = vendorCarts.reduce((s, c) => {
    const isFree = vendorMeta?.[c.vendorId]?.offers_free_delivery;
    if (isFree) return s;
    return s + standardDeliveryFee(c.currency);
  }, 0);

  // Coupon discount is derived from the applied coupon + current totals so it
  // stays live as the customer adds or removes items.
  const couponDiscount = (() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.kind === "flat") return Math.min(appliedCoupon.value, grandSubtotal);
    if (appliedCoupon.kind === "percent")
      return Math.round((grandSubtotal * appliedCoupon.value) / 100);
    if (appliedCoupon.kind === "free_delivery") return grandDelivery;
    return 0;
  })();

  const grandTotal = Math.max(0, grandSubtotal + grandDelivery - couponDiscount);

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError("Enter a code");
      return;
    }
    const match = COUPONS[code];
    if (!match) {
      setCouponError("That code isn't valid");
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon({ code, ...match });
    setCouponError(null);
    toast.success(`Coupon applied · ${match.label}`);
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  };

  // A vendor cart is "below minimum" if its own subtotal is under its minOrder.
  const failingVendors = vendorCarts.filter((c) => {
    const sub = c.items.reduce((s, i) => s + i.price * i.quantity, 0);
    return sub < c.minOrder;
  });
  const canCheckout =
    vendorCarts.length > 0 &&
    failingVendors.length === 0 &&
    outOfRangeVendors.length === 0 &&
    !!resolvedAddress &&
    !placing;

  // Validate first, then ask for the wallet PIN. Nothing is created or charged
  // until the PIN is verified.
  const placeAllOrders = () => {
    if (!resolvedAddress) return toast.error("Please enter a delivery address");
    if (failingVendors.length > 0) {
      const v = failingVendors[0];
      return toast.error(
        `${v.vendorName} needs a minimum order of ${fmtWith(v.minOrder, v.currency)}`,
      );
    }
    // Catch this before money moves, not after a rider rejects the job.
    if (outOfRangeVendors.length > 0) {
      const { cart, radius } = outOfRangeVendors[0];
      return toast.error(
        `${cart.vendorName} only delivers within ${Math.round(radius)} km of their kitchen. Change your address or remove them from the cart.`,
      );
    }

    setPinOpen(true);
  };

  const payAndPlaceOrders = async () => {
    setPlacing(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        toast.error("Please sign in to place an order");
        navigate({ to: "/auth" });
        return;
      }

      const w = await refreshWallet();
      if (w.balance < grandTotal) {
        toast.error("Insufficient wallet balance. Please top up your wallet.");
        navigate({ to: "/wallet" });
        return;
      }

      // Create every order first — one row per vendor. Do them serially so a
      // partial failure doesn't leave orphan orders in flight.
      const orderIds: string[] = [];
      for (const cart of vendorCarts) {
        const { data: orderId, error } = await supabase.rpc("create_order", {
          p_vendor_id: cart.vendorId,
          p_items: cart.items.map((i) => ({ menu_item_id: i.menuItemId, quantity: i.quantity })),
          p_delivery_address: resolvedAddress,
          p_customer_note: note.trim() || undefined,
          p_scheduled_for:
            isScheduled && scheduleTime ? new Date(scheduleTime).toISOString() : undefined,
          p_calculated_delivery_fee: standardDeliveryFee(cart.currency),
        });
        if (error) throw error;
        if (!orderId) throw new Error(`Could not create order for ${cart.vendorName}`);
        orderIds.push(orderId as unknown as string);
      }

      // Clear the local cart now that everything is placed on the server.
      for (const c of vendorCarts) clearVendorCart(c.vendorId);

      // Pay each order from the server-side wallet — the RPC atomically
      // debits the balance and marks the order paid.
      for (const orderId of orderIds) {
        await walletPayOrder(orderId);
      }

      celebrate({
        title: orderIds.length > 1 ? `${orderIds.length} orders placed` : "Order placed",
        body: "Paid from your wallet. The kitchen has it now.",
      });
      navigate({ to: "/orders" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not place order");
      navigate({ to: "/orders" });
    } finally {
      setPlacing(false);
    }
  };

  return {
    vendorCarts,
    vendorMeta,
    setQuantity,
    removeItem,
    clearVendorCart,
    addresses,
    address,
    setAddress,
    selectedAddressId,
    setSelectedAddressId,
    formatAddress,
    note,
    setNote,
    isScheduled,
    setIsScheduled,
    scheduleTime,
    setScheduleTime,
    couponInput,
    setCouponInput,
    couponError,
    setCouponError,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    couponDiscount,
    fmtWith,
    primaryCurrency,
    grandSubtotal,
    grandDelivery,
    grandTotal,
    failingVendors,
    outOfRangeVendors,
    canCheckout,
    placing,
    pinOpen,
    setPinOpen,
    placeAllOrders,
    payAndPlaceOrders,
  };
}

export type Checkout = ReturnType<typeof useCheckout>;
