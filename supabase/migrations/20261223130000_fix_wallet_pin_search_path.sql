-- Fix: "function gen_salt(unknown) does not exist" when setting a wallet PIN.
--
-- Supabase installs pgcrypto in the "extensions" schema, but these functions
-- only searched "public", so crypt() and gen_salt() could not be found.
ALTER FUNCTION public.wallet_pin_set(TEXT, TEXT) SET search_path = public, extensions;
ALTER FUNCTION public.wallet_pin_verify(TEXT) SET search_path = public, extensions;
