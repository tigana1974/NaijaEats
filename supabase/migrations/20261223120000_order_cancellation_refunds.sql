-- Refund wallet-paid orders when they are cancelled.
--
-- This runs as a trigger so every way of cancelling an order (vendor screen,
-- Xora, admin, a direct API call) returns the money in the same transaction:
-- an order can never end up cancelled with the customer's money still gone.

-- ---------------------------------------------------------------------------
-- 1. Internal money helpers are callable only by other database functions.
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.wallet_move(UUID, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.wallet_ensure(UUID) FROM PUBLIC, anon, authenticated;

-- Order totals and delivery fees must be sensible amounts.
-- NOT VALID: enforced from now on without failing on any existing row.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_fees_not_negative;
ALTER TABLE public.orders ADD CONSTRAINT orders_fees_not_negative
  CHECK (
    delivery_fee >= 0 AND delivery_fee < 1000000000
    AND subsidized_delivery_fee >= 0 AND subsidized_delivery_fee < 1000000000
  ) NOT VALID;

-- Postgres treats NaN as larger than every number, so it passes "amount > 0"
-- and "balance >= 0" checks and would turn a balance into NaN. The upper limits
-- above and here reject it.
CREATE OR REPLACE FUNCTION public.wallet_move(
  p_user UUID, p_amount NUMERIC, p_type TEXT, p_title TEXT, p_note TEXT DEFAULT NULL
)
RETURNS NUMERIC
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC;
BEGIN
  IF p_amount IS NULL OR abs(p_amount) >= 1000000000 THEN
    RAISE EXCEPTION 'Invalid amount';
  END IF;
  PERFORM public.wallet_ensure(p_user);
  SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id = p_user FOR UPDATE;
  IF v_balance + p_amount < 0 THEN
    RAISE EXCEPTION 'Insufficient wallet balance';
  END IF;
  UPDATE public.wallet_accounts
  SET balance = v_balance + p_amount, updated_at = now()
  WHERE user_id = p_user;
  INSERT INTO public.wallet_ledger (user_id, type, title, note, amount)
  VALUES (p_user, p_type, p_title, p_note, p_amount);
  RETURN v_balance + p_amount;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. What was returned to the customer. NULL when nothing was.
-- ---------------------------------------------------------------------------
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC;

-- ---------------------------------------------------------------------------
-- 3. Cancel rules + refund
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_order_cancellation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cancelling BOOLEAN := NEW.status = 'cancelled' AND OLD.status <> 'cancelled';
  v_paid NUMERIC;
  v_vendor_name TEXT;
BEGIN
  -- Only this function decides what was refunded.
  NEW.refunded_amount := OLD.refunded_amount;

  -- Reopening would hand over food whose payment has already been returned.
  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled order cannot be reopened';
  END IF;

  -- Once the food has left, only an admin can cancel. Otherwise an order could
  -- be delivered, paid out to the vendor, and then refunded as well.
  IF v_cancelling
     AND OLD.status IN ('picked_up', 'delivered')
     AND auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'This order has already left the kitchen. Contact support to cancel it';
  END IF;

  IF v_cancelling THEN
    NEW.cancelled_at := COALESCE(NEW.cancelled_at, now());
  END IF;

  -- Refund on cancellation, or when an admin marks the order refunded.
  -- payment_status can only leave 'paid' once, so this can only happen once.
  IF OLD.payment_status = 'paid' AND (v_cancelling OR NEW.payment_status = 'refunded') THEN
    -- Return exactly what wallet_pay_order took. No matching debit means the
    -- order was not paid from a wallet (card, or before wallets were real), so
    -- crediting it would create money. Those are left for an admin to settle.
    SELECT -l.amount INTO v_paid
    FROM public.wallet_ledger l
    WHERE l.user_id = OLD.customer_id
      AND l.type = 'order'
      AND l.note = '#' || SUBSTR(OLD.id::text, 1, 8)
      AND l.amount = -OLD.total
      AND l.amount < 0
    LIMIT 1;

    IF v_paid IS NOT NULL THEN
      SELECT name INTO v_vendor_name FROM public.vendors WHERE id = OLD.vendor_id;

      PERFORM public.wallet_move(
        OLD.customer_id, v_paid, 'order',
        'Refund — ' || COALESCE(v_vendor_name, 'vendor'),
        '#' || SUBSTR(OLD.id::text, 1, 8)
      );
      NEW.payment_status := 'refunded';
      NEW.refunded_amount := v_paid;

      INSERT INTO public.notifications (user_id, type, title, message, link)
      VALUES (
        OLD.customer_id, 'wallet', 'Refund in your wallet',
        CASE WHEN OLD.currency = 'GBP' THEN '£' ELSE '₦' END
          || to_char(v_paid, 'FM999,999,990.00')
          || ' for your order from ' || COALESCE(v_vendor_name, 'the vendor')
          || ' is back in your wallet.',
        '/wallet'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_order_cancellation() FROM PUBLIC, anon, authenticated;

-- BEFORE triggers run in name order. This must come after
-- orders_prevent_money_tampering, which rejects payment_status changes made by
-- the caller but should not see the one made here.
DROP TRIGGER IF EXISTS orders_refund_on_cancel ON public.orders;
CREATE TRIGGER orders_refund_on_cancel
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.handle_order_cancellation();

-- ---------------------------------------------------------------------------
-- 4. Take the delivery job off the board, and tell a rider who had claimed it
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_order_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  WITH stopped AS (
    UPDATE public.deliveries
    SET status = 'cancelled'
    WHERE order_id = NEW.id AND status IN ('unassigned', 'assigned', 'picked_up')
    RETURNING rider_id
  )
  INSERT INTO public.notifications (user_id, type, title, message, link)
  SELECT rider_id, 'order', 'Delivery cancelled',
         'The order was cancelled, so this delivery is off your list.', '/rider/dashboard'
  FROM stopped
  WHERE rider_id IS NOT NULL;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cancel_order_delivery() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_order_cancelled_stop_delivery ON public.orders;
CREATE TRIGGER on_order_cancelled_stop_delivery
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.cancel_order_delivery();

-- Jobs for orders that were cancelled before this existed.
UPDATE public.deliveries d
SET status = 'cancelled'
FROM public.orders o
WHERE o.id = d.order_id AND o.status = 'cancelled' AND d.status IN ('unassigned', 'assigned');

-- ---------------------------------------------------------------------------
-- 5. Paying: refuse cancelled and refunded orders, and lock the order so a
--    double tap or a simultaneous cancellation cannot charge it twice.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wallet_pay_order(p_order_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_order public.orders;
  v_vendor_name TEXT;
  v_balance NUMERIC;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF v_order.customer_id <> v_user THEN RAISE EXCEPTION 'This is not your order'; END IF;
  IF v_order.status = 'cancelled' THEN RAISE EXCEPTION 'This order was cancelled'; END IF;
  IF v_order.payment_status = 'paid' THEN RAISE EXCEPTION 'Order is already paid'; END IF;
  IF v_order.payment_status = 'refunded' THEN RAISE EXCEPTION 'This order was refunded'; END IF;
  IF COALESCE(v_order.total, 0) <= 0 THEN RAISE EXCEPTION 'This order has no amount to pay'; END IF;

  SELECT name INTO v_vendor_name FROM public.vendors WHERE id = v_order.vendor_id;
  v_balance := public.wallet_move(
    v_user, -v_order.total, 'order',
    'Order — ' || COALESCE(v_vendor_name, 'vendor'),
    '#' || SUBSTR(p_order_id::text, 1, 8)
  );

  PERFORM set_config('app.bypass_order_money_guard', 'true', true);
  UPDATE public.orders SET payment_status = 'paid' WHERE id = p_order_id;

  RETURN v_balance;
END;
$$;

NOTIFY pgrst, 'reload schema';
