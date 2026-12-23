import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { RoleShell } from "@/components/naija/RoleShell";
import {
  LogOut,
  User,
  MapPin,
  CreditCard,
  Settings,
  HelpCircle,
  ChevronRight,
  Camera,
  Crown,
  PiReceiptDuotone,
  PiChatCircleDotsDuotone,
  PiGiftDuotone,
  PiWalletDuotone,
} from "@/components/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { useRef, useState } from "react";
import { AvatarCropDialog } from "@/components/naija/AvatarCropDialog";
import { PremiumAccountBanner } from "@/components/naija/PremiumUpsellDialog";
import { NAIJA_ONE_ON_SALE } from "@/lib/premium";
import { refreshWallet } from "@/lib/wallet";
import { useMyRole } from "@/hooks/useMyRole";
import { clearAllLocalUsernames, loadLocalUsername } from "@/lib/username";

export const Route = createFileRoute("/_authenticated/account")({
  component: AccountPage,
});

type MenuGroup = {
  title: string;
  items: { label: string; Icon: typeof User; to: string; hint?: string }[];
};

const QUICK_LINKS = [
  { label: "Orders", Icon: PiReceiptDuotone, to: "/orders" },
  { label: "Messages", Icon: PiChatCircleDotsDuotone, to: "/chats" },
  { label: "Invite", Icon: PiGiftDuotone, to: "/referrals" },
] as const;

function AccountPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const { data: profile } = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      return data;
    },
  });
  const { data: roles } = useQuery({
    queryKey: ["roles", user.id],
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      return data ?? [];
    },
  });

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    localStorage.removeItem("vendor-store");
    clearAllLocalUsernames();
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  };

  const displayName = profile?.full_name || user.email?.split("@")[0] || "Your account";
  // Prefer the Supabase-persisted username, fall back to the per-user local
  // cache (which is scoped by auth uid so no cross-account leakage).
  const username = (profile as any)?.username as string | undefined | null;
  const usernameHandle = username || loadLocalUsername(user.id) || null;
  const initials = (profile?.full_name || user.email || "?")
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s: string) => s[0]?.toUpperCase())
    .join("");
  const roleList = roles?.map((r: any) => r.role).join(", ") || "customer";

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be under 10MB");
      return;
    }
    setPendingFile(file);
  };

  const handleCropped = async (blob: Blob) => {
    setPendingFile(null);
    setUploading(true);
    try {
      const path = `${user.id}/avatar-${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (upErr) throw upErr;
      const { data: signed, error: signErr } = await supabase.storage
        .from("avatars")
        .createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (signErr || !signed?.signedUrl) throw signErr || new Error("Could not sign URL");
      const { error: updErr } = await supabase
        .from("profiles")
        .update({ avatar_url: signed.signedUrl })
        .eq("id", user.id);
      if (updErr) throw updErr;
      await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      toast.success("Profile photo updated");
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    if (!profile?.avatar_url) return;
    setUploading(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", user.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      toast.success("Profile photo removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove photo");
    } finally {
      setUploading(false);
    }
  };

  const { data: wallet } = useQuery({ queryKey: ["wallet-balance", user.id], queryFn: refreshWallet });
  const { data: role } = useMyRole();

  // Vendors and riders have their own inbox, so this one is for customers only.
  const quickLinks = QUICK_LINKS.filter((l) => l.to !== "/chats" || !role || role === "customer");

  const groups: MenuGroup[] = [
    {
      title: "Your details",
      items: [
        { label: "Personal information", Icon: User, to: "/personal-info", hint: user.email },
        { label: "Addresses", Icon: MapPin, to: "/addresses", hint: "Where we deliver" },
        { label: "Payment methods", Icon: CreditCard, to: "/payment-methods" },
      ],
    },
    {
      title: "More",
      items: [
        {
          label: "Naija One",
          Icon: Crown,
          to: "/subscription",
          hint: NAIJA_ONE_ON_SALE ? "Free delivery, cashback, VIP" : "Not on sale right now",
        },
        { label: "Settings", Icon: Settings, to: "/settings" },
        { label: "Help and support", Icon: HelpCircle, to: "/help" },
      ],
    },
  ];

  return (
    <RoleShell containerClassName="mx-auto w-full max-w-5xl px-4 pb-36 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pb-16 lg:pt-8">
      <h1 className="font-display text-[28px] font-bold leading-tight sm:text-4xl">Profile</h1>

      <div className="mt-5 grid gap-5 lg:mt-7 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-7">
        {/* Who you are */}
        <section className="rounded-[28px] bg-card p-6 shadow-card lg:sticky lg:top-24">
          <div className="flex items-center gap-4 lg:flex-col lg:text-center">
            <div className="relative shrink-0">
              <Avatar className="h-[84px] w-[84px] lg:h-28 lg:w-28">
                {profile?.avatar_url ? (
                  <AvatarImage src={profile.avatar_url} alt={displayName} className="object-cover" />
                ) : null}
                <AvatarFallback className="bg-[var(--brand-clay)] font-display text-2xl font-bold text-white">
                  {initials || "?"}
                </AvatarFallback>
              </Avatar>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                aria-label="Change profile photo"
                className="absolute -bottom-2 -right-2 grid h-9 w-9 place-items-center rounded-full bg-[#171714] text-white ring-4 ring-card transition-colors hover:bg-black disabled:opacity-60"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFilePicked}
              />
            </div>
            <div className="min-w-0 flex-1 lg:mt-1 lg:w-full">
              <h2 className="break-words font-display text-xl font-bold leading-tight lg:text-2xl">
                {displayName}
              </h2>
              <Link
                to="/personal-info"
                className="mt-1 inline-block max-w-full truncate text-sm font-semibold text-[var(--brand-clay-dark)] dark:text-[#ff8f8a] hover:underline"
              >
                {usernameHandle ? `@${usernameHandle}` : "Add a username"}
              </Link>
              {/* Customers don't need to be told they are customers. */}
              {role && role !== "customer" && (
                <p className="mt-1 text-[13px] capitalize text-muted-foreground">{roleList}</p>
              )}
              {uploading ? (
                <p className="mt-1 text-[13px] text-muted-foreground">Saving photo…</p>
              ) : profile?.avatar_url ? (
                <button
                  type="button"
                  onClick={removePhoto}
                  className="mt-1 block text-[13px] text-muted-foreground hover:text-red-600 lg:mx-auto"
                >
                  Remove photo
                </button>
              ) : null}
            </div>
          </div>

          <Link
            to="/wallet"
            className="mt-6 flex items-center justify-between gap-3 rounded-3xl bg-[#171714] p-5 text-left text-white transition-colors hover:bg-black"
          >
            <span className="min-w-0">
              <span className="block text-[13px] text-white/65">Wallet balance</span>
              <span className="mt-1 block truncate font-display text-2xl font-bold tabular-nums">
                {wallet ? `₦${wallet.balance.toLocaleString()}` : "…"}
              </span>
            </span>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#f0bd43] text-[#171714]">
              <PiWalletDuotone className="h-6 w-6" />
            </span>
          </Link>
        </section>

        <div className="min-w-0 space-y-6">
          <PremiumAccountBanner />

          <div className="grid auto-cols-fr grid-flow-col gap-3 sm:gap-4">
            {quickLinks.map(({ label, Icon, to }) => (
              <Link
                key={to}
                to={to}
                className="flex flex-col items-center gap-2.5 rounded-3xl bg-card px-2 py-5 text-center text-[13px] font-bold shadow-card transition-shadow duration-300 hover:shadow-float sm:text-sm"
              >
                <Icon className="h-7 w-7 text-[var(--brand-clay)]" />
                {label}
              </Link>
            ))}
          </div>

          {groups.map((group) => (
            <section key={group.title}>
              <h2 className="mb-2.5 px-1 text-[15px] font-bold tracking-normal">{group.title}</h2>
              <ul className="rounded-3xl bg-card p-2 shadow-card">
                {group.items.map(({ label, Icon, to, hint }) => (
                  <li key={to}>
                    <Link
                      to={to}
                      className="flex min-h-[60px] items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors hover:bg-muted/70"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold">{label}</span>
                        {hint && (
                          <span className="block truncate text-[13px] text-muted-foreground">
                            {hint}
                          </span>
                        )}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <button
            type="button"
            onClick={signOut}
            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-card text-[15px] font-bold text-red-700 shadow-card transition-colors hover:bg-red-50"
          >
            <LogOut className="h-5 w-5" /> Log out
          </button>
        </div>
      </div>
      <AvatarCropDialog
        file={pendingFile}
        onCancel={() => setPendingFile(null)}
        onCropped={handleCropped}
      />
    </RoleShell>
  );
}
