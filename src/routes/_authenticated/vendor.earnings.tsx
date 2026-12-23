import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/naija/AppShell";
import { AdirePattern } from "@/components/motion/AdirePattern";
import { CountUp } from "@/components/motion/CountUp";
import { useDrawerOpen } from "@/hooks/useDrawerOpen";
import { useMyRole } from "@/hooks/useMyRole";
import { useVendorStore } from "@/hooks/useVendorStore";
import { useWalletPin } from "@/hooks/useWalletPin";
import {
  addBankAccount,
  getBankAccounts,
  getVendorTxns,
  getVendorWallet,
  isWalletMissing,
  removeBankAccount,
  vendorMoney,
  withdrawEarnings,
  type BankAccount,
  type VendorBalance,
  type VendorTxn,
} from "@/lib/vendorWallet";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Loader2,
  PiBankDuotone,
  PiClockDuotone,
  PiCrownDuotone,
  PiForkKnifeDuotone,
  PiPercentDuotone,
  PiReceiptDuotone,
  PiWalletDuotone,
  Plus,
  Trash2,
  X,
} from "@/components/icons";

export const Route = createFileRoute("/_authenticated/vendor/earnings")({
  component: BusinessWalletPage,
});

function BusinessWalletPage() {
  const { data: role } = useMyRole();
  const { activeShopId } = useVendorStore();
  if (activeShopId === "ALL") return <Navigate to="/vendor/shops" replace />;
  if (role && role !== "vendor") return <Navigate to="/" replace />;
  return (
    <AppShell>
      <BusinessWallet activeShopId={activeShopId} />
    </AppShell>
  );
}

type Sheet = "withdraw" | "bank" | null;

function BusinessWallet({ activeShopId }: { activeShopId: string | null }) {
  const qc = useQueryClient();
  const { askPin, pinDialog } = useWalletPin();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [chosenCurrency, setChosenCurrency] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [sending, setSending] = useState(false);

  const shop = useQuery({
    queryKey: ["vendor-wallet-shop", activeShopId],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const { data, error } = await supabase
        .from("vendors")
        .select("id, name")
        .eq("owner_id", u.user.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data?.find((v) => v.id === activeShopId) ?? data?.[0] ?? null;
    },
  });
  const shopId = shop.data?.id;

  const wallet = useQuery({
    queryKey: ["vendor-wallet", shopId],
    enabled: !!shopId,
    queryFn: () => getVendorWallet(shopId!),
    retry: (count, error) => !isWalletMissing(error) && count < 2,
  });
  const balances = wallet.data?.balances ?? [];
  const balance = balances.find((b) => b.currency === chosenCurrency) ?? balances[0];
  const currency = balance?.currency;

  const txns = useQuery({
    queryKey: ["vendor-wallet-txns", shopId, currency],
    enabled: !!shopId && !!currency,
    queryFn: () => getVendorTxns(shopId!, currency!),
  });
  const banks = useQuery({
    queryKey: ["vendor-bank-accounts"],
    enabled: wallet.isSuccess,
    queryFn: getBankAccounts,
  });
  const payouts = useQuery({
    queryKey: ["vendor-payout-status", shopId],
    enabled: wallet.isSuccess,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("payouts")
        .select("id, status")
        .eq("vendor_id", shopId);
      if (error) throw error;
      return new Map<string, string>((data ?? []).map((p: any) => [p.id, p.status]));
    },
  });

  const refresh = () =>
    Promise.all(
      ["vendor-wallet", "vendor-wallet-txns", "vendor-payout-status", "vendor-bank-accounts"].map(
        (key) => qc.invalidateQueries({ queryKey: [key] }),
      ),
    );

  const withdraw = (amount: number, bank: BankAccount) => {
    if (!shopId || !currency) return;
    askPin({
      title: "Confirm withdrawal",
      amountLabel: `${vendorMoney(amount, currency)} to ${bank.bank_name}`,
      onVerified: async (pin) => {
        setSending(true);
        try {
          await withdrawEarnings({
            vendorId: shopId,
            currency,
            amount,
            bankAccountId: bank.id,
            pin,
          });
          toast.success("Withdrawal requested", {
            description: "We'll let you know when the money has been sent.",
          });
          setSheet(null);
        } catch (e) {
          // The request may have arrived even though the reply didn't.
          const lost = /fetch|network|load failed/i.test((e as Error)?.message ?? "");
          toast.error(
            lost
              ? "Your connection dropped. Check your activity before trying again."
              : (e as Error)?.message || "Could not request the withdrawal",
          );
          if (lost) setSheet(null);
        } finally {
          setSending(false);
          void refresh();
        }
      },
    });
  };

  const loading = shop.isLoading || wallet.isLoading;
  const failed = shop.error ?? wallet.error;
  const visible = (txns.data ?? []).filter((t) =>
    filter === "all" ? true : filter === "in" ? t.amount > 0 : t.amount < 0,
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:pb-12">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Business wallet
        </h1>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">
          {shop.data
            ? `What ${shop.data.name} has earned, ready to withdraw.`
            : "What your shop has earned, ready to withdraw."}
        </p>
      </header>

      {failed ? (
        <Notice
          title={
            isWalletMissing(failed)
              ? "Your business wallet is being set up"
              : "We couldn't load your wallet"
          }
          body={
            isWalletMissing(failed)
              ? "Withdrawals will open here shortly. Your orders and earnings are safe."
              : "Check your connection and try again."
          }
          action={
            <button
              onClick={() => void (shop.error ? shop.refetch() : wallet.refetch())}
              className="rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background"
            >
              Try again
            </button>
          }
        />
      ) : !loading && !shop.data ? (
        <Notice
          title="Add your shop first"
          body="Your earnings will show here once your shop starts taking orders."
          action={
            <Link
              to="/vendor/shops"
              className="rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background"
            >
              Go to my shops
            </Link>
          }
        />
      ) : (
        <>
          {balances.length > 1 && (
            <div className="mt-5 inline-flex rounded-full bg-muted p-1 text-sm font-semibold">
              {balances.map((b) => (
                <button
                  key={b.currency}
                  onClick={() => setChosenCurrency(b.currency)}
                  aria-pressed={b.currency === currency}
                  className={`rounded-full px-4 py-2 transition ${b.currency === currency ? "bg-card shadow-sm" : "text-muted-foreground"}`}
                >
                  {b.currency === "GBP" ? "Pounds" : b.currency === "NGN" ? "Naira" : b.currency}
                </button>
              ))}
            </div>
          )}

          <section className="relative mt-6 overflow-hidden rounded-3xl bg-[#0f2f27] p-6 text-white shadow-float sm:p-9">
            <AdirePattern
              seed={shop.data?.name ?? "naijaeats"}
              className="opacity-30 [mask-image:linear-gradient(100deg,transparent_35%,black_90%)]"
            />
            <div className="relative">
              <p className="text-sm font-medium text-white/70">Available to withdraw</p>
              <p className="mt-2 break-words font-display text-[2.6rem] font-semibold leading-none tracking-tight tabular-nums sm:text-6xl">
                {balance ? (
                  <CountUp
                    key={`${shopId}-${balance.currency}`}
                    value={balance.available}
                    format={(n) => vendorMoney(n, balance.currency)}
                  />
                ) : (
                  <span className="inline-block h-[1em] w-48 animate-pulse rounded-xl bg-white/10" />
                )}
              </p>
              {balance && balance.available < 0 && (
                <p className="mt-3 max-w-md text-sm text-[#f2cc72]">
                  A refund or commission came in after you withdrew. Your next orders will cover it.
                </p>
              )}
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  onClick={() => setSheet(banks.data?.length ? "withdraw" : "bank")}
                  disabled={!balance || balance.available < 1 || !banks.isSuccess}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[#f0bd43] px-6 text-sm font-bold text-[#171714] transition active:scale-[0.98] disabled:opacity-40"
                >
                  <ArrowUpRight className="h-5 w-5" /> Withdraw
                </button>
                <button
                  onClick={() => setSheet("bank")}
                  disabled={!balance}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-white/10 px-5 text-sm font-semibold transition hover:bg-white/15 active:scale-[0.98] disabled:opacity-40"
                >
                  <Plus className="h-5 w-5" /> Add bank account
                </button>
              </div>
            </div>
          </section>

          {balance && (
            <section className="mt-4 grid gap-3 sm:grid-cols-3">
              <Stat
                Icon={PiClockDuotone}
                label="Pending"
                value={vendorMoney(balance.pending, balance.currency)}
                hint={
                  balance.pending_orders
                    ? `${balance.pending_orders} paid ${balance.pending_orders === 1 ? "order" : "orders"} still to be delivered`
                    : "Paid orders show here until they're delivered"
                }
              />
              <Stat
                Icon={PiBankDuotone}
                label="On its way to your bank"
                value={vendorMoney(balance.withdrawing, balance.currency)}
                hint="Withdrawals you've requested"
              />
              <Stat
                Icon={PiPercentDuotone}
                label="Earned so far"
                value={vendorMoney(balance.earned, balance.currency)}
                hint={`After commission, now ${wallet.data!.commission_pct}% per order`}
              />
            </section>
          )}

          {!!banks.data?.length && (
            <section className="mt-9">
              <h2 className="font-display text-xl font-semibold">Bank accounts</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {banks.data.map((bank) => (
                  <BankCard key={bank.id} bank={bank} onRemoved={refresh} />
                ))}
              </ul>
            </section>
          )}

          <section className="mt-9">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-xl font-semibold">Activity</h2>
              <div className="inline-flex rounded-full bg-muted p-1 text-xs font-semibold">
                {(["all", "in", "out"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    aria-pressed={filter === f}
                    className={`rounded-full px-3.5 py-2 transition ${filter === f ? "bg-card shadow-sm" : "text-muted-foreground"}`}
                  >
                    {f === "all" ? "All" : f === "in" ? "Money in" : "Money out"}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 rounded-3xl bg-card p-2 shadow-card">
              {txns.isLoading || loading ? (
                <div className="grid place-items-center py-14 text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              ) : txns.error ? (
                <p className="px-5 py-12 text-center text-sm text-muted-foreground">
                  We couldn't load your activity.{" "}
                  <button
                    className="font-semibold text-foreground underline"
                    onClick={() => void txns.refetch()}
                  >
                    Try again
                  </button>
                </p>
              ) : visible.length === 0 ? (
                <p className="px-5 py-12 text-center text-sm text-muted-foreground">
                  {txns.data?.length
                    ? "Nothing here for this filter."
                    : "Your first delivered order will show up here."}
                </p>
              ) : (
                <ul>
                  {visible.map((t) => (
                    <TxnRow
                      key={t.id}
                      txn={t}
                      currency={currency!}
                      status={t.payout_id ? payouts.data?.get(t.payout_id) : undefined}
                    />
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}

      <Link
        to="/wallet"
        className="group mt-9 flex items-center gap-4 rounded-3xl bg-card p-5 shadow-card transition hover:shadow-float"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-muted">
          <PiWalletDuotone className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Personal wallet</span>
          <span className="block text-sm text-muted-foreground">
            For your own food orders and sending money. Kept apart from your business.
          </span>
        </span>
        <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" />
      </Link>

      {sheet === "withdraw" && balance && (
        <WithdrawSheet
          balance={balance}
          banks={banks.data ?? []}
          sending={sending}
          onAddBank={() => setSheet("bank")}
          onSubmit={withdraw}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "bank" && balance && (
        <BankSheet
          uk={balance.currency === "GBP"}
          onSaved={() => {
            setSheet(null);
            void refresh();
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {pinDialog}
    </div>
  );
}

function Notice({ title, body, action }: { title: string; body: string; action: ReactNode }) {
  return (
    <div className="mt-6 rounded-3xl bg-card px-6 py-14 text-center shadow-card">
      <PiWalletDuotone className="mx-auto h-10 w-10 text-muted-foreground" />
      <p className="mt-4 font-display text-xl font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      <div className="mt-6">{action}</div>
    </div>
  );
}

function Stat({
  Icon,
  label,
  value,
  hint,
}: {
  Icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-3xl bg-card p-5 shadow-card">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-5 w-5" /> {label}
      </div>
      <div className="mt-2 font-display text-2xl font-semibold tabular-nums">{value}</div>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

const BANK_STATUS = {
  pending: { label: "Being checked", tone: "bg-amber-100 text-amber-900" },
  verified: { label: "Ready to use", tone: "bg-emerald-100 text-emerald-900" },
  rejected: { label: "Not accepted", tone: "bg-red-100 text-red-900" },
};

function BankCard({ bank, onRemoved }: { bank: BankAccount; onRemoved: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const status = BANK_STATUS[bank.status];
  const remove = async () => {
    setBusy(true);
    try {
      await removeBankAccount(bank.id);
      toast.success("Bank account removed");
      onRemoved();
    } catch {
      toast.error("Could not remove that account");
      setBusy(false);
    }
  };
  return (
    <li className="rounded-3xl bg-card p-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-muted">
          <PiBankDuotone className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{bank.bank_name}</p>
          <p className="truncate text-sm text-muted-foreground">
            ••{bank.account_number.slice(-4)}, {bank.account_name}
          </p>
          <span
            className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`}
          >
            {status.label}
          </span>
        </div>
        {!confirming && (
          <button
            onClick={() => setConfirming(true)}
            aria-label={`Remove ${bank.bank_name} account`}
            className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      {confirming && (
        <div className="mt-4 flex items-center gap-2 text-sm">
          <span className="flex-1">Remove this account?</span>
          <button
            onClick={() => setConfirming(false)}
            className="rounded-full bg-muted px-4 py-2 font-semibold"
          >
            Keep
          </button>
          <button
            onClick={() => void remove()}
            disabled={busy}
            className="rounded-full bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      )}
    </li>
  );
}

const TXN_ICON: Record<VendorTxn["type"], ComponentType<{ className?: string }>> = {
  sale: PiForkKnifeDuotone,
  commission: PiPercentDuotone,
  refund: ArrowUpRight,
  invoice: PiReceiptDuotone,
  plan: PiCrownDuotone,
  withdrawal: PiBankDuotone,
  withdrawal_returned: ArrowDownLeft,
};
const PAYOUT_STATUS: Record<string, string> = {
  requested: "Requested",
  processing: "Being sent",
  paid: "Sent",
  rejected: "Not sent",
};

function TxnRow({ txn, currency, status }: { txn: VendorTxn; currency: string; status?: string }) {
  const Icon = TXN_ICON[txn.type] ?? PiWalletDuotone;
  const incoming = txn.amount > 0;
  const date = new Date(txn.created_at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <li className="flex items-center gap-3 rounded-2xl px-3 py-3.5 sm:gap-4 sm:px-4">
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${incoming ? "bg-emerald-50 text-emerald-800" : "bg-muted text-foreground/70"}`}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{txn.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {txn.type === "withdrawal" && status ? `${PAYOUT_STATUS[status]}, ` : ""}
          {date}
          {txn.note ? `, ${txn.note}` : ""}
        </p>
      </div>
      <span
        className={`shrink-0 text-sm font-semibold tabular-nums sm:text-base ${incoming ? "text-emerald-700" : ""}`}
      >
        {incoming ? "+" : "−"}
        {vendorMoney(Math.abs(txn.amount), currency)}
      </span>
    </li>
  );
}

function SheetFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useDrawerOpen();
  // In a portal so the app shell cannot clip it or sit on top of it.
  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-foreground shadow-float animate-in slide-in-from-bottom-4 duration-200 sm:max-w-md sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 place-items-center rounded-full bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const field =
  "mt-1.5 h-12 w-full rounded-2xl bg-muted px-4 text-base outline-none focus:ring-2 focus:ring-[#0f2f27]/40";
const primary =
  "mt-6 inline-flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-full bg-[#0f2f27] text-sm font-bold text-white transition active:scale-[0.99] disabled:opacity-40";

function WithdrawSheet({
  balance,
  banks,
  sending,
  onAddBank,
  onSubmit,
  onClose,
}: {
  balance: VendorBalance;
  banks: BankAccount[];
  sending: boolean;
  onAddBank: () => void;
  onSubmit: (amount: number, bank: BankAccount) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState("");
  const [bankId, setBankId] = useState<string | null>(null);
  const uk = balance.currency === "GBP";
  const matching = banks.filter((b) => !!b.sort_code === uk);
  const ready = matching.filter((b) => b.status === "verified");
  const bank = ready.find((b) => b.id === bankId) ?? ready[0];
  const amount = /^\d+(\.\d{1,2})?$/.test(input) ? Number(input) : 0;
  const tooMuch = amount > balance.available;

  return (
    <SheetFrame title="Withdraw" onClose={onClose}>
      {ready.length === 0 ? (
        <>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            {matching.some((b) => b.status === "pending")
              ? "We're still checking your bank account. You can withdraw as soon as it's ready."
              : `Add a ${uk ? "UK" : "Nigerian"} bank account to withdraw this balance.`}
          </p>
          <button onClick={onAddBank} className={primary}>
            <Plus className="h-5 w-5" /> Add bank account
          </button>
        </>
      ) : (
        <>
          <label className="mt-5 block text-sm font-semibold">
            Amount
            <span className="mt-1.5 flex h-16 items-center gap-1 rounded-2xl bg-muted px-4 focus-within:ring-2 focus-within:ring-[#0f2f27]/40">
              <span className="font-display text-2xl font-semibold">{uk ? "£" : "₦"}</span>
              <input
                autoFocus
                inputMode="decimal"
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/[^\d.]/g, ""))}
                placeholder="0"
                className="min-w-0 flex-1 bg-transparent font-display text-2xl font-semibold tabular-nums outline-none"
              />
              <button
                type="button"
                onClick={() => setInput(String(balance.available))}
                className="rounded-full bg-card px-3.5 py-2 text-xs font-bold shadow-sm"
              >
                All
              </button>
            </span>
          </label>
          <p
            className={`mt-2 text-sm ${tooMuch ? "font-semibold text-red-700" : "text-muted-foreground"}`}
          >
            {tooMuch ? "That's more than you have. " : ""}
            {vendorMoney(balance.available, balance.currency)} available
          </p>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">Send to</legend>
            <div className="mt-1.5 space-y-2">
              {ready.map((b) => (
                <label
                  key={b.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl p-3.5 transition ${b.id === bank?.id ? "bg-[#0f2f27]/10" : "bg-muted"}`}
                >
                  <input
                    type="radio"
                    name="bank"
                    checked={b.id === bank?.id}
                    onChange={() => setBankId(b.id)}
                    className="h-4 w-4 accent-[#0f2f27]"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{b.bank_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      ••{b.account_number.slice(-4)}, {b.account_name}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <button
            onClick={() => bank && onSubmit(amount, bank)}
            disabled={!bank || amount < 1 || tooMuch || sending}
            className={primary}
          >
            {sending && <Loader2 className="h-5 w-5 animate-spin" />}
            {amount >= 1 && !tooMuch
              ? `Withdraw ${vendorMoney(amount, balance.currency)}`
              : "Withdraw"}
          </button>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            NaijaEats reviews each withdrawal before sending it.
          </p>
        </>
      )}
    </SheetFrame>
  );
}

const NG_BANKS = [
  "Access Bank",
  "Ecobank",
  "Fidelity Bank",
  "First Bank",
  "FCMB",
  "GTBank",
  "Kuda",
  "Moniepoint",
  "OPay",
  "PalmPay",
  "Polaris Bank",
  "Stanbic IBTC",
  "Sterling Bank",
  "UBA",
  "Union Bank",
  "Unity Bank",
  "Wema Bank",
  "Zenith Bank",
];
const UK_BANKS = [
  "Barclays",
  "Halifax",
  "HSBC",
  "Lloyds",
  "Metro Bank",
  "Monzo",
  "Nationwide",
  "NatWest",
  "Revolut",
  "Santander",
  "Starling",
  "TSB",
];

function BankSheet({
  uk,
  onSaved,
  onClose,
}: {
  uk: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [bankName, setBankName] = useState("");
  const [number, setNumber] = useState("");
  const [sortCode, setSortCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const digits = uk ? 8 : 10;
  const valid =
    bankName.trim() &&
    name.trim().length > 1 &&
    number.length === digits &&
    (!uk || sortCode.length === 6);

  const save = async () => {
    setBusy(true);
    try {
      await addBankAccount({
        bank_name: bankName.trim(),
        account_number: number,
        account_name: name.trim(),
        sort_code: uk ? sortCode.replace(/(\d\d)(\d\d)(\d\d)/, "$1-$2-$3") : null,
      });
      toast.success("Bank account added", {
        description: "We'll check it before your first withdrawal.",
      });
      onSaved();
    } catch (e) {
      toast.error((e as Error)?.message || "Could not save that account");
      setBusy(false);
    }
  };

  return (
    <SheetFrame
      title={uk ? "Add a UK bank account" : "Add a Nigerian bank account"}
      onClose={onClose}
    >
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !busy) void save();
        }}
      >
        <label className="block text-sm font-semibold">
          Bank
          <input
            list="bank-names"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            maxLength={60}
            placeholder={uk ? "Monzo" : "GTBank"}
            className={field}
          />
          <datalist id="bank-names">
            {(uk ? UK_BANKS : NG_BANKS).map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>
        {uk && (
          <label className="block text-sm font-semibold">
            Sort code
            <input
              inputMode="numeric"
              value={sortCode}
              onChange={(e) => setSortCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6 digits"
              className={`${field} tabular-nums`}
            />
          </label>
        )}
        <label className="block text-sm font-semibold">
          Account number
          <input
            inputMode="numeric"
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, digits))}
            placeholder={`${digits} digits`}
            className={`${field} tabular-nums`}
          />
        </label>
        <label className="block text-sm font-semibold">
          Name on the account
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            className={field}
          />
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          We check every account before the first withdrawal, to keep your money safe.
        </p>
        <button type="submit" disabled={!valid || busy} className={`${primary} !mt-2`}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" />} Save account
        </button>
      </form>
    </SheetFrame>
  );
}
