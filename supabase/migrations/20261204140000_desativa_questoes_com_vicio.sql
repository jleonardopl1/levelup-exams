-- =============================================================================
-- Questões com vício de tamanho saem do app (decisão do dono, 04/12/2026)
--
-- "Excluir do app e do banco todas as questões em que a resposta correta é evidentemente
-- mais longa que as erradas." Para não apagar em cascata o histórico dos alunos
-- (user_answers, user_question_attempts e mock_exam_items usam ON DELETE CASCADE), a
-- questão é DESATIVADA (is_active = false): some do quiz, da revisão e do simulado, e
-- uma cópia fica em backup.questions_vicio_20261204, sem acesso de anon/authenticated.
-- Apagar de vez fica para depois da prova da Câmara de Cuiabá (20/12), só com o dono.
--
-- Régua: as regras A e B de length-cue.ts, as mesmas de public.question_length_cue
-- (20261128120000), que pegam a correta mais longa:
--   A) a correta é a mais longa e passa a maior errada em mais de 20% e em 10+ caracteres;
--   B) a correta passa a média das erradas em mais de 50% e em 25+ caracteres.
-- A regra C (correta muito mais CURTA, pista invertida) não entra: o dono definiu o vício
-- como a correta mais longa. A contagem dela sai no NOTICE para decisão.
--
-- Vale para todas as origens (autoral antiga, trilha e ia_diaria). Idempotente: na
-- segunda execução não há mais questão ativa com vício e o backup não duplica.
-- =============================================================================
CREATE SCHEMA IF NOT EXISTS backup;
REVOKE ALL ON SCHEMA backup FROM PUBLIC;
DO $$ BEGIN
  EXECUTE 'REVOKE ALL ON SCHEMA backup FROM anon, authenticated';
EXCEPTION WHEN undefined_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.question_length_cue_longer(p_alternativas text[], p_correta integer)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  WITH l AS (
    SELECT (u.i - 1)::integer AS idx, length(btrim(regexp_replace(u.a, '\s+', ' ', 'g'))) AS n
    FROM unnest(p_alternativas) WITH ORDINALITY AS u(a, i)
  ), s AS (
    SELECT max(n) FILTER (WHERE idx = p_correta) AS c,
           max(n) FILTER (WHERE idx <> p_correta) AS mx,
           avg(n) FILTER (WHERE idx <> p_correta) AS av
    FROM l
  )
  SELECT coalesce(
       (c > mx AND c > 1.2 * mx AND c - mx >= 10)
    OR (c > 1.5 * av AND c - av >= 25), false)
  FROM s
$$;
COMMENT ON FUNCTION public.question_length_cue_longer(text[], integer) IS
  'true quando a correta é evidentemente mais longa (regras A/B de length-cue.ts).';
REVOKE ALL ON FUNCTION public.question_length_cue_longer(text[], integer) FROM PUBLIC;
DO $$ BEGIN
  EXECUTE 'REVOKE ALL ON FUNCTION public.question_length_cue_longer(text[], integer) FROM anon, authenticated';
EXCEPTION WHEN undefined_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS backup.questions_vicio_20261204 (LIKE public.questions INCLUDING DEFAULTS);
ALTER TABLE backup.questions_vicio_20261204 ADD COLUMN IF NOT EXISTS backed_up_at timestamptz DEFAULT now();
DO $$ BEGIN
  EXECUTE 'REVOKE ALL ON backup.questions_vicio_20261204 FROM anon, authenticated';
EXCEPTION WHEN undefined_object THEN NULL; END $$;

DO $$
DECLARE
  v_backup integer;
  v_off integer;
  v_inverted integer;
BEGIN
  INSERT INTO backup.questions_vicio_20261204
  SELECT q.* FROM public.questions q
  WHERE q.is_active
    AND public.question_length_cue_longer(q.alternativas, q.correta)
    AND NOT EXISTS (SELECT 1 FROM backup.questions_vicio_20261204 b WHERE b.id = q.id);
  GET DIAGNOSTICS v_backup = ROW_COUNT;

  UPDATE public.questions SET is_active = false
  WHERE is_active AND public.question_length_cue_longer(alternativas, correta);
  GET DIAGNOSTICS v_off = ROW_COUNT;

  SELECT count(*) INTO v_inverted FROM public.questions
  WHERE is_active AND public.question_length_cue(alternativas, correta);

  RAISE NOTICE 'vicio de tamanho: % copiadas para o backup, % desativadas; % ativas ainda com a correta muito mais curta (regra C, nao desativadas)',
    v_backup, v_off, v_inverted;
END $$;
