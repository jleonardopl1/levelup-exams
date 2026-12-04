-- =============================================================================
-- Público só de concursos, maior de 18 anos (D19, decisão do dono, 04/12/2026)
--
-- O LevelUp deixa de atender ENEM e vestibular. O cadastro passa a registrar, no
-- servidor, que a pessoa declarou ter 18 anos ou mais:
--   - cadastro por e-mail: o app manda adult_confirmed = true nos metadados e
--     handle_new_user grava profiles.adult_confirmed_at;
--   - login social (Google) e contas antigas: o app pede a confirmação uma vez e chama
--     confirm_adult(), que grava o horário do servidor.
-- O cliente não escreve a coluna direto (protect_profile_privileged_columns).
-- Idempotente (IF NOT EXISTS, CREATE OR REPLACE).
-- =============================================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS adult_confirmed_at timestamptz;
COMMENT ON COLUMN public.profiles.adult_confirmed_at IS
  'Quando a pessoa declarou ter 18 anos ou mais (D19). NULL = ainda não declarou.';

-- Mesmo corpo de 20261110160000_profile_names_from_oauth.sql + a declaração de idade.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name, avatar_url, adult_confirmed_at)
  VALUES (
    new.id,
    public._display_name_from_meta(COALESCE(new.raw_user_meta_data, '{}'::jsonb)),
    public._avatar_from_meta(COALESCE(new.raw_user_meta_data, '{}'::jsonb)),
    CASE WHEN COALESCE(new.raw_user_meta_data ->> 'adult_confirmed', '') = 'true' THEN now() END
  );
  RETURN new;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Mesmo corpo de 20261113150000_premium_grants.sql + a coluna de idade protegida.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Somente service_role / funcoes SECURITY DEFINER (current_user = owner) alteram o plano.
  IF current_user IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.tier := 'free';
      NEW.billing_tier := 'free';
      NEW.adult_confirmed_at := NULL;
    ELSE
      NEW.tier := OLD.tier;
      NEW.billing_tier := OLD.billing_tier;
      NEW.user_id := OLD.user_id;
      NEW.id := OLD.id;
      NEW.created_at := OLD.created_at;
      NEW.adult_confirmed_at := OLD.adult_confirmed_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_profile_privileged_columns() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.confirm_adult()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_at timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET adult_confirmed_at = coalesce(adult_confirmed_at, now())
  WHERE user_id = v_uid
  RETURNING adult_confirmed_at INTO v_at;
  RETURN v_at;
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_adult() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_adult() TO authenticated;
