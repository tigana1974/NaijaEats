-- Business wallet for restaurants, chefs and grocers.
--
-- Vendors earn money and withdraw it, so their earnings live in their own
-- ledger, one balance per shop and currency, apart from the customer wallet.
-- Money becomes available when a paid order is delivered, less commission.
--
-- Safe to run more than once.

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'refunded_amount'
  ) THEN
    RAISE EXCEPTION 'Run 20261223120000_order_cancellation_refunds.sql before this file';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 1. Ledger. Rows are only ever added, by the functions below.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendor_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN
    ('sale', 'commission', 'refund', 'invoice', 'plan', 'withdrawal', 'withdrawal_returned')),
  title TEXT NOT NULL,
  note TEXT,
  amount NUMERIC NOT NULL CHECK (abs(amount) < 1000000000), -- positive = in, negative = out
  currency TEXT NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  payout_id UUID REFERENCES public.payouts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vendor_ledger_vendor
  ON public.vendor_ledger(vendor_id, currency, created_at DESC);
-- An order or a withdrawal can only be counted once.
CREATE UNIQUE INDEX IF NOT EXISTS uq_vendor_ledger_order
  ON public.vendor_ledger(order_id, type) WHERE order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_vendor_ledger_payout
  ON public.vendor_ledger(payout_id, vendor_id, type) WHERE payout_id IS NOT NULL;

ALTER TABLE public.vendor_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_ledger FROM anon, authenticated;
GRANT SELECT ON public.vendor_ledger TO authenticated;
GRANT ALL ON public.vendor_ledger TO service_role;

DROP POLICY IF EXISTS "Owners and admins view the business ledger" ON public.vendor_ledger;
CREATE POLICY "Owners and admins view the business ledger"
  ON public.vendor_ledger FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.owner_id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 2. Commission: the rate advertised for the vendor's plan, or the platform
--    default if that is lower. Enterprise is "custom", so it uses the best
--    published rate.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_commission_pct(p_vendor_id UUID)
RETURNS NUMERIC
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT GREATEST(0, LEAST(
    COALESCE((SELECT default_commission_pct FROM public.platform_settings WHERE id = 1), 15),
    CASE WHEN p.vendor_plan_expires_at < now() THEN 12
         WHEN p.vendor_plan = 'premium' THEN 8
         WHEN p.vendor_plan IN ('pro', 'enterprise') THEN 5
         ELSE 12 END
  ))
  FROM public.vendors v LEFT JOIN public.profiles p ON p.id = v.owner_id
  WHERE v.id = p_vendor_id;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_commission_pct(UUID) FROM PUBLIC, anon, authenticated;

-- The plan now decides the commission, so it only changes through a purchase
-- or an admin. Runs as the caller: inside the purchase functions current_user
-- is the function owner, so those are not affected.
CREATE OR REPLACE FUNCTION public.protect_vendor_plan()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.vendor_plan := 'basic';
    NEW.vendor_plan_expires_at := NULL;
  ELSE
    NEW.vendor_plan := OLD.vendor_plan;
    NEW.vendor_plan_expires_at := OLD.vendor_plan_expires_at;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_protect_vendor_plan ON public.profiles;
CREATE TRIGGER profiles_protect_vendor_plan
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_plan();

-- ---------------------------------------------------------------------------
-- 3. Earnings: credited when a paid order is delivered, taken back if that
--    order is later refunded or cancelled.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_settle_order(p_order public.orders)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_ref TEXT := '#' || SUBSTR(p_order.id::text, 1, 8);
  v_net NUMERIC;
  v_pct NUMERIC;
  v_fee NUMERIC;
  v_back NUMERIC;
BEGIN
  IF p_order.status = 'delivered' AND p_order.payment_status = 'paid' THEN
    -- Food total, less any delivery fee the vendor chose to cover.
    v_net := ROUND(GREATEST(0, COALESCE(p_order.subtotal, 0) - COALESCE(p_order.subsidized_delivery_fee, 0)), 2);
    IF v_net = 0 THEN RETURN; END IF;
    INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency, order_id, created_at)
    VALUES (p_order.vendor_id, 'sale', 'Order ' || v_ref, NULL, v_net, p_order.currency, p_order.id,
            COALESCE(p_order.delivered_at, now()))
    ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN; END IF;

    v_pct := COALESCE(public.vendor_commission_pct(p_order.vendor_id), 0);
    v_fee := LEAST(v_net, ROUND(p_order.subtotal * v_pct / 100, 2));
    IF v_fee > 0 THEN
      INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency, order_id, created_at)
      VALUES (p_order.vendor_id, 'commission', 'NaijaEats commission', trim_scale(v_pct) || '% on order ' || v_ref,
              -v_fee, p_order.currency, p_order.id, COALESCE(p_order.delivered_at, now()))
      ON CONFLICT DO NOTHING;
    END IF;
  ELSIF p_order.payment_status = 'refunded' OR p_order.status = 'cancelled' THEN
    SELECT SUM(amount) INTO v_back FROM public.vendor_ledger
    WHERE order_id = p_order.id AND type IN ('sale', 'commission');
    IF COALESCE(v_back, 0) > 0 THEN
      INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency, order_id)
      VALUES (p_order.vendor_id, 'refund', 'Refunded order ' || v_ref, NULL, -v_back, p_order.currency, p_order.id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_settle_order(public.orders) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.on_order_settle_vendor()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM public.vendor_settle_order(NEW);
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.on_order_settle_vendor() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_settle_vendor ON public.orders;
CREATE TRIGGER orders_settle_vendor
AFTER UPDATE ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.payment_status IS DISTINCT FROM NEW.payment_status)
EXECUTE FUNCTION public.on_order_settle_vendor();

-- ---------------------------------------------------------------------------
-- 4. Bank accounts: details can only be verified by an admin, and changing
--    them sends the account back for checking.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_bank_account_status()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
  ELSIF ROW(NEW.user_id, NEW.account_name, NEW.account_number, NEW.bank_name, NEW.sort_code)
        IS DISTINCT FROM ROW(OLD.user_id, OLD.account_name, OLD.account_number, OLD.bank_name, OLD.sort_code) THEN
    NEW.status := 'pending';
  ELSE
    NEW.status := OLD.status;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_bank_account_status() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS bank_accounts_protect_status ON public.bank_accounts;
CREATE TRIGGER bank_accounts_protect_status
BEFORE INSERT OR UPDATE ON public.bank_accounts
FOR EACH ROW EXECUTE FUNCTION public.protect_bank_account_status();

-- ---------------------------------------------------------------------------
-- 5. Bring existing orders and payouts into the ledger (first run only for
--    payouts, which are matched to the owner's shops by currency).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  o public.orders;
BEGIN
  FOR o IN SELECT * FROM public.orders WHERE status = 'delivered' AND payment_status = 'paid' LOOP
    PERFORM public.vendor_settle_order(o);
  END LOOP;
END $$;

DO $$
DECLARE
  p RECORD;
  s RECORD;
  v_left NUMERIC;
  v_take NUMERIC;
  v_first UUID;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payouts' AND column_name = 'vendor_id'
  ) THEN RETURN; END IF;

  ALTER TABLE public.payouts
    ADD COLUMN vendor_id UUID REFERENCES public.vendors(id) ON DELETE RESTRICT,
    ADD COLUMN bank_account_id UUID REFERENCES public.bank_accounts(id) ON DELETE SET NULL;

  FOR p IN SELECT * FROM public.payouts WHERE status <> 'rejected' ORDER BY requested_at LOOP
    v_left := p.amount;
    v_first := NULL;
    FOR s IN
      SELECT v.id, COALESCE((SELECT SUM(l.amount) FROM public.vendor_ledger l
                             WHERE l.vendor_id = v.id AND l.currency = p.currency), 0) AS balance
      FROM public.vendors v
      WHERE v.owner_id = p.user_id AND v.currency = p.currency
      ORDER BY 2 DESC, v.created_at
    LOOP
      v_first := COALESCE(v_first, s.id);
      v_take := LEAST(v_left, GREATEST(s.balance, 0));
      IF v_take > 0 THEN
        INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency, payout_id, created_at)
        VALUES (s.id, 'withdrawal', 'Withdrawal', p.payout_method, -v_take, p.currency, p.id, p.requested_at);
        v_left := v_left - v_take;
      END IF;
    END LOOP;
    IF v_first IS NOT NULL THEN
      IF v_left > 0 THEN
        INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency, payout_id, created_at)
        VALUES (v_first, 'withdrawal', 'Withdrawal', p.payout_method, -v_left, p.currency, p.id, p.requested_at)
        ON CONFLICT (payout_id, vendor_id, type) WHERE payout_id IS NOT NULL
        DO UPDATE SET amount = vendor_ledger.amount + EXCLUDED.amount;
      END IF;
      UPDATE public.payouts SET vendor_id = v_first WHERE id = p.id;
    END IF;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Balances
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_wallet_summary(p_vendor_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_vendor public.vendors;
  v_pct NUMERIC;
BEGIN
  SELECT * INTO v_vendor FROM public.vendors WHERE id = p_vendor_id;
  IF auth.uid() IS NULL OR v_vendor.id IS NULL
     OR (v_vendor.owner_id IS DISTINCT FROM auth.uid() AND NOT public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'This is not your shop';
  END IF;
  v_pct := public.vendor_commission_pct(p_vendor_id);

  RETURN jsonb_build_object(
    'commission_pct', v_pct,
    'balances', (
      WITH settled AS (
        SELECT currency,
               SUM(amount) AS available,
               COALESCE(SUM(amount) FILTER (WHERE type IN ('sale', 'commission', 'refund', 'invoice')), 0) AS earned
        FROM public.vendor_ledger WHERE vendor_id = p_vendor_id GROUP BY currency
      ), waiting AS (
        SELECT currency, COUNT(*) AS orders,
               SUM(n - LEAST(n, ROUND(subtotal * v_pct / 100, 2))) AS pending
        FROM (
          SELECT currency, subtotal, ROUND(GREATEST(0, subtotal - subsidized_delivery_fee), 2) AS n
          FROM public.orders
          WHERE vendor_id = p_vendor_id AND payment_status = 'paid' AND status NOT IN ('delivered', 'cancelled')
        ) x GROUP BY currency
      ), onway AS (
        SELECT currency, SUM(amount) AS withdrawing FROM public.payouts
        WHERE vendor_id = p_vendor_id AND status IN ('requested', 'processing') GROUP BY currency
      ), codes AS (
        SELECT v_vendor.currency AS currency UNION SELECT currency FROM settled UNION SELECT currency FROM waiting
      )
      SELECT jsonb_agg(jsonb_build_object(
        'currency', c.currency,
        'available', COALESCE(s.available, 0),
        'earned', COALESCE(s.earned, 0),
        'pending', COALESCE(w.pending, 0),
        'pending_orders', COALESCE(w.orders, 0),
        'withdrawing', COALESCE(y.withdrawing, 0)
      ) ORDER BY (c.currency = v_vendor.currency) DESC, c.currency)
      FROM codes c
      LEFT JOIN settled s USING (currency)
      LEFT JOIN waiting w USING (currency)
      LEFT JOIN onway y USING (currency)
    )
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_wallet_summary(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_wallet_summary(UUID) TO authenticated;

-- Takes money out of a shop's balance. The shop row is locked first, so two
-- requests at the same moment cannot both spend the same money.
CREATE OR REPLACE FUNCTION public.vendor_debit(
  p_vendor_id UUID, p_currency TEXT, p_amount NUMERIC, p_type TEXT,
  p_title TEXT, p_note TEXT DEFAULT NULL, p_payout_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_balance NUMERIC;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount >= 1000000000 THEN RAISE EXCEPTION 'Enter a valid amount'; END IF;
  PERFORM 1 FROM public.vendors WHERE id = p_vendor_id FOR NO KEY UPDATE;
  SELECT COALESCE(SUM(amount), 0) INTO v_balance FROM public.vendor_ledger
  WHERE vendor_id = p_vendor_id AND currency = p_currency;
  IF v_balance < p_amount THEN RAISE EXCEPTION 'That is more than your available balance'; END IF;
  INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency, payout_id)
  VALUES (p_vendor_id, p_type, p_title, p_note, -p_amount, p_currency, p_payout_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_debit(UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Withdrawals
-- ---------------------------------------------------------------------------
-- A wrong PIN is returned, not raised: raising would undo the failed-attempt
-- count that locks the PIN.
CREATE OR REPLACE FUNCTION public.vendor_withdraw(
  p_vendor_id UUID, p_currency TEXT, p_amount NUMERIC, p_bank_account_id UUID, p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_bank public.bank_accounts;
  v_payout UUID;
  v_method TEXT;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vendors WHERE id = p_vendor_id AND owner_id = v_user) THEN
    RAISE EXCEPTION 'This is not your shop';
  END IF;
  IF p_amount IS NULL OR p_amount < 1 OR p_amount >= 1000000000 OR p_amount <> ROUND(p_amount, 2) THEN
    RAISE EXCEPTION 'Enter a valid amount';
  END IF;
  SELECT * INTO v_bank FROM public.bank_accounts WHERE id = p_bank_account_id AND user_id = v_user FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose a bank account'; END IF;
  IF v_bank.status <> 'verified' THEN RAISE EXCEPTION 'This bank account has not been verified yet'; END IF;
  IF (p_currency = 'GBP') <> (NULLIF(TRIM(v_bank.sort_code), '') IS NOT NULL) THEN
    RAISE EXCEPTION 'Choose a bank account in the same country as this balance';
  END IF;
  IF public.wallet_pin_verify(p_pin) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Incorrect PIN. Please try again.');
  END IF;

  -- Kept as text, so the record still shows where the money went if the
  -- vendor changes the saved account later.
  v_method := v_bank.bank_name || ' · ' || v_bank.account_number
    || COALESCE(' · ' || NULLIF(TRIM(v_bank.sort_code), ''), '') || ' · ' || v_bank.account_name;
  INSERT INTO public.payouts (user_id, vendor_id, bank_account_id, amount, currency, payout_method)
  VALUES (v_user, p_vendor_id, v_bank.id, p_amount, p_currency, v_method)
  RETURNING id INTO v_payout;
  PERFORM public.vendor_debit(p_vendor_id, p_currency, p_amount, 'withdrawal', 'Withdrawal',
    v_bank.bank_name || ' ••' || RIGHT(v_bank.account_number, 4), v_payout);

  RETURN jsonb_build_object('ok', true, 'payout_id', v_payout);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_withdraw(UUID, TEXT, NUMERIC, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_withdraw(UUID, TEXT, NUMERIC, UUID, TEXT) TO authenticated;

-- Vendor requests now go through vendor_withdraw. Riders keep the old form.
DROP POLICY IF EXISTS "Vendors and riders request own payouts" ON public.payouts;
DROP POLICY IF EXISTS "Riders request own payouts" ON public.payouts;
CREATE POLICY "Riders request own payouts"
  ON public.payouts FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND vendor_id IS NULL AND bank_account_id IS NULL
    AND status = 'requested' AND public.has_role(auth.uid(), 'rider')
  );

CREATE OR REPLACE FUNCTION public.vendor_payout_rules()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF OLD.vendor_id IS NULL THEN RETURN NEW; END IF;
  IF ROW(NEW.amount, NEW.currency, NEW.user_id, NEW.vendor_id)
     IS DISTINCT FROM ROW(OLD.amount, OLD.currency, OLD.user_id, OLD.vendor_id) THEN
    RAISE EXCEPTION 'A withdrawal cannot be edited. Reject it and ask the vendor to request again';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'rejected' THEN
      RAISE EXCEPTION 'This withdrawal was rejected and the money is back in the vendor''s balance';
    END IF;
    IF NEW.status = 'rejected' THEN
      INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency, payout_id)
      SELECT vendor_id, 'withdrawal_returned', 'Withdrawal returned', NEW.admin_note, -amount, currency, payout_id
      FROM public.vendor_ledger WHERE payout_id = NEW.id AND type = 'withdrawal'
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_payout_rules() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS payouts_vendor_rules ON public.payouts;
CREATE TRIGGER payouts_vendor_rules
BEFORE UPDATE ON public.payouts
FOR EACH ROW EXECUTE FUNCTION public.vendor_payout_rules();

CREATE OR REPLACE FUNCTION public.notify_payout_status()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_money TEXT := CASE NEW.currency WHEN 'GBP' THEN '£' WHEN 'NGN' THEN '₦' ELSE NEW.currency || ' ' END
    || to_char(NEW.amount, 'FM999,999,990.00');
  v_title TEXT;
  v_msg TEXT;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;

  CASE NEW.status
    WHEN 'processing' THEN v_title := 'Payout processing'; v_msg := 'Your payout of ' || v_money || ' is being processed.';
    WHEN 'paid'       THEN v_title := 'Payout completed';  v_msg := 'Your payout of ' || v_money || ' has been sent.';
    WHEN 'rejected'   THEN v_title := 'Payout rejected';
      v_msg := CASE WHEN NEW.vendor_id IS NULL THEN 'Your payout request was rejected — check with support.'
                    ELSE 'Your withdrawal of ' || v_money || ' was not sent. The money is back in your balance.' END;
    ELSE RETURN NEW;
  END CASE;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (NEW.user_id, 'payout', v_title, v_msg,
          CASE WHEN NEW.vendor_id IS NULL THEN '/rider/earnings' ELSE '/vendor/earnings' END);
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Plans can be paid from a shop's earnings
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_plan_price(p_plan TEXT, p_cadence TEXT, p_region TEXT)
RETURNS NUMERIC
LANGUAGE plpgsql IMMUTABLE SET search_path = public
AS $$
BEGIN
  IF p_plan IS NULL OR p_plan NOT IN ('premium','pro','enterprise') THEN RAISE EXCEPTION 'Invalid plan'; END IF;
  IF p_cadence IS NULL OR p_cadence NOT IN ('monthly','yearly') THEN RAISE EXCEPTION 'Invalid cadence'; END IF;
  IF p_region IS NULL OR p_region NOT IN ('NG','UK') THEN RAISE EXCEPTION 'Invalid region'; END IF;
  RETURN CASE p_region || ' ' || p_plan || ' ' || p_cadence
    WHEN 'NG premium monthly' THEN 15000     WHEN 'NG premium yearly' THEN 144000
    WHEN 'NG pro monthly' THEN 30000         WHEN 'NG pro yearly' THEN 288000
    WHEN 'NG enterprise monthly' THEN 75000  WHEN 'NG enterprise yearly' THEN 720000
    WHEN 'UK premium monthly' THEN 39        WHEN 'UK premium yearly' THEN 374
    WHEN 'UK pro monthly' THEN 79            WHEN 'UK pro yearly' THEN 758
    WHEN 'UK enterprise monthly' THEN 199    WHEN 'UK enterprise yearly' THEN 1910
  END;
END;
$$;

CREATE OR REPLACE FUNCTION public.vendor_plan_pay_from_earnings(
  p_vendor_id UUID, p_plan TEXT, p_cadence TEXT, p_region TEXT
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vendors WHERE id = p_vendor_id AND owner_id = v_user) THEN
    RAISE EXCEPTION 'This is not your shop';
  END IF;
  PERFORM public.vendor_debit(
    p_vendor_id, CASE p_region WHEN 'UK' THEN 'GBP' ELSE 'NGN' END,
    public.vendor_plan_price(p_plan, p_cadence, p_region), 'plan',
    INITCAP(p_plan) || ' plan', INITCAP(p_cadence)
  );
  UPDATE public.profiles
  SET vendor_plan = p_plan,
      vendor_plan_expires_at = GREATEST(COALESCE(vendor_plan_expires_at, now()), now())
        + CASE p_cadence WHEN 'monthly' THEN INTERVAL '30 days' ELSE INTERVAL '365 days' END
  WHERE id = v_user;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_plan_pay_from_earnings(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_plan_pay_from_earnings(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. Chat invoices pay into the shop's business wallet
-- ---------------------------------------------------------------------------
ALTER TABLE public.wallet_ledger DROP CONSTRAINT IF EXISTS wallet_ledger_type_check;
ALTER TABLE public.wallet_ledger ADD CONSTRAINT wallet_ledger_type_check CHECK (type IN
  ('topup','bonus','send','receive','order','referral','request','premium','invoice'));

CREATE OR REPLACE FUNCTION public.chat_invoice_pay(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_invoice public.chat_invoices;
  v_customer UUID;
  v_vendor_id UUID;
  v_vendor_name TEXT;
  v_payer_name TEXT;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  SELECT * INTO v_invoice
  FROM public.chat_invoices
  WHERE code = UPPER(TRIM(p_code))
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_invoice.status <> 'unpaid' THEN RAISE EXCEPTION 'This invoice is no longer unpaid'; END IF;
  IF v_invoice.issuer_id = v_user THEN RAISE EXCEPTION 'You cannot pay your own invoice'; END IF;

  SELECT c.customer_id, c.vendor_id, v.name
    INTO v_customer, v_vendor_id, v_vendor_name
  FROM public.conversations c
  JOIN public.vendors v ON v.id = c.vendor_id
  WHERE c.id = v_invoice.conversation_id;

  SELECT COALESCE(NULLIF(full_name, ''), 'Someone') INTO v_payer_name
  FROM public.profiles WHERE id = v_user;

  PERFORM public.wallet_move(
    v_user,
    -v_invoice.amount,
    'invoice',
    'Paid ' || COALESCE(v_vendor_name, 'vendor') || ' invoice',
    'INV-' || v_invoice.code
  );
  INSERT INTO public.vendor_ledger (vendor_id, type, title, note, amount, currency)
  VALUES (
    v_vendor_id, 'invoice', 'Invoice paid by ' || COALESCE(v_payer_name, 'customer'),
    'INV-' || v_invoice.code, v_invoice.amount, v_invoice.currency
  );

  UPDATE public.chat_invoices
  SET status = 'paid', payer_id = v_user, paid_at = now(), updated_at = now()
  WHERE id = v_invoice.id
  RETURNING * INTO v_invoice;

  INSERT INTO public.notifications (user_id, title, message, type, link)
  VALUES (
    v_invoice.issuer_id,
    'Invoice paid',
    COALESCE(v_payer_name, 'A customer') || ' paid invoice INV-' || v_invoice.code || '.',
    'wallet',
    '/vendor/messages/' || v_invoice.conversation_id
  );

  IF v_customer IS DISTINCT FROM v_user AND v_customer IS DISTINCT FROM v_invoice.issuer_id THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_customer,
      'Your invoice was paid',
      COALESCE(v_payer_name, 'Someone') || ' paid invoice INV-' || v_invoice.code || ' for you.',
      'wallet',
      '/chats/' || v_vendor_id
    );
  END IF;

  RETURN to_jsonb(v_invoice);
END;
$$;

NOTIFY pgrst, 'reload schema';
