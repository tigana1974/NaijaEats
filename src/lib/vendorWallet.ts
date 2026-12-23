import { supabase } from "@/integrations/supabase/client";

/**
 * The business wallet: what a shop has earned and can withdraw. It is separate
 * from the customer wallet in `wallet.ts`. Balances are worked out and enforced
 * in the database (`vendor_ledger`); nothing here can create money.
 */
export type VendorBalance = {
  currency: string;
  available: number;
  /** Everything earned after commission and refunds, before withdrawals. */
  earned: number;
  pending: number;
  pending_orders: number;
  withdrawing: number;
};

export type VendorWalletSummary = { commission_pct: number; balances: VendorBalance[] };

export type VendorTxn = {
  id: string;
  type:
    "sale" | "commission" | "refund" | "invoice" | "plan" | "withdrawal" | "withdrawal_returned";
  title: string;
  note: string | null;
  amount: number;
  payout_id: string | null;
  created_at: string;
};

export type BankAccount = {
  id: string;
  account_name: string;
  account_number: string;
  bank_name: string;
  sort_code: string | null;
  status: "pending" | "verified" | "rejected";
};

// These tables and functions are newer than the generated Supabase types.
const db = supabase as any;

export const vendorMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);

/** True when the database has not been given the business wallet update yet. */
export const isWalletMissing = (error: unknown) =>
  ["PGRST202", "PGRST205", "42P01", "42883"].includes((error as { code?: string })?.code ?? "");

export async function getVendorWallet(vendorId: string): Promise<VendorWalletSummary> {
  const { data, error } = await db.rpc("vendor_wallet_summary", { p_vendor_id: vendorId });
  if (error) throw error;
  return data as VendorWalletSummary;
}

export async function getVendorTxns(vendorId: string, currency: string): Promise<VendorTxn[]> {
  const { data, error } = await db
    .from("vendor_ledger")
    .select("id, type, title, note, amount, payout_id, created_at")
    .eq("vendor_id", vendorId)
    .eq("currency", currency)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((t: VendorTxn) => ({ ...t, amount: Number(t.amount) }));
}

export async function getBankAccounts(): Promise<BankAccount[]> {
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await db
    .from("bank_accounts")
    .select("id, account_name, account_number, bank_name, sort_code, status")
    .eq("user_id", u.user?.id)
    .eq("user_type", "vendor")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function addBankAccount(account: Omit<BankAccount, "id" | "status">) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  const { error } = await db
    .from("bank_accounts")
    .insert({ ...account, user_id: u.user.id, user_type: "vendor" });
  if (error) throw error;
}

export async function removeBankAccount(id: string) {
  const { error } = await db.from("bank_accounts").delete().eq("id", id);
  if (error) throw error;
}

export async function withdrawEarnings(input: {
  vendorId: string;
  currency: string;
  amount: number;
  bankAccountId: string;
  pin: string;
}) {
  const { data, error } = await db.rpc("vendor_withdraw", {
    p_vendor_id: input.vendorId,
    p_currency: input.currency,
    p_amount: input.amount,
    p_bank_account_id: input.bankAccountId,
    p_pin: input.pin,
  });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.error ?? "Could not request the withdrawal");
}

/**
 * Commission actually charged per order, for admin reports. Orders that are not
 * in the ledger (unpaid, for example) are left out.
 */
export async function getOrderCommissions(orderIds: string[]): Promise<Map<string, number>> {
  const charged = new Map<string, number>();
  for (let i = 0; i < orderIds.length; i += 100) {
    const { data, error } = await db
      .from("vendor_ledger")
      .select("order_id, amount, type")
      .in("type", ["sale", "commission"])
      .in("order_id", orderIds.slice(i, i + 100));
    if (error) {
      if (isWalletMissing(error)) return charged;
      throw error;
    }
    for (const row of data ?? []) {
      const fee = row.type === "commission" ? -Number(row.amount) : 0;
      charged.set(row.order_id, (charged.get(row.order_id) ?? 0) + fee);
    }
  }
  return charged;
}
