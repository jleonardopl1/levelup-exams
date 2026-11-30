-- =============================================================================
-- Teto de 25% dos créditos mensais do Lovable para a geração de questões e o Radar.
--
-- Decisão do dono (30/11/2026), depois de o saldo acabar de 16 a 19/11 (gateway 402: geração,
-- Radar e o Mentor de um aluno pararam) e de restarem 1,16 crédito em 30/11:
--   1. geração e Radar pausados em 30/11 (cron.job.active = false, feito no banco) e religados
--      só depois da renovação de 11/12 — esta migration NÃO religa nada;
--   2. os dois juntos gastam no máximo 25% dos créditos mensais, em ritmo estável no ciclo;
--   3. o Radar roda no máximo 2 vezes por semana, a menos que o gasto esteja dentro do ritmo;
--   4. matérias específicas: de 42 para 21 questões novas por semana.
--
-- O teto é aplicado no código (supabase/functions/_shared/ai/budget.ts). Aqui ficam:
--   A. a RPC que soma os tokens do ciclo (só service_role);
--   B. a configuração (platform_settings.ai_background_budget), editável sem publicar função;
--   C. o volume das específicas;
--   D. o horário do Radar (diário às 06:17 UTC, depois da geração; o código decide se roda).
--
-- Idempotente. Sem pg_cron, só avisa. Ordem: publique generate-track-questions e radar-concursos
-- desta versão e aplique esta migration; sem a RPC, as funções novas não geram nada (falha fechada).
-- =============================================================================

-- A. Tokens gastos desde um instante pelas funções informadas (entrada + saída + raciocínio).
CREATE OR REPLACE FUNCTION public.ai_tokens_since(p_since timestamptz, p_functions text[])
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(sum(
           COALESCE(r.input_tokens, 0)::bigint
         + COALESCE(r.output_tokens, 0)::bigint
         + CASE WHEN jsonb_typeof(r.metadata -> 'reasoning_tokens') = 'number'
                THEN (r.metadata ->> 'reasoning_tokens')::numeric::bigint ELSE 0 END
         ), 0)::bigint
  FROM public.ai_runs r
  WHERE r.created_at >= p_since
    AND r.function_name = ANY (p_functions)
$$;
REVOKE ALL ON FUNCTION public.ai_tokens_since(timestamptz, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_tokens_since(timestamptz, text[]) TO service_role;

-- B. Configuração do teto: 25% dos 100 créditos do plano Pro, conversão calibrada pela aba Usage
--    (27,04 créditos em ~4,3 M de tokens em 11/2026) e renovação no dia 11. Não sobrescreve ajuste
--    já feito. monthly_credits = 0 desliga os dois jobs.
INSERT INTO public.platform_settings (key, value)
VALUES ('ai_background_budget', '{"monthly_credits": 25, "credits_per_million_tokens": 6.3, "billing_day": 11}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- C. Específicas do cargo: 42 -> 21 por semana (3 por dia). O banco tem 129–136 questões ativas
--    por matéria específica; o Simulado Oficial usa 40.
UPDATE public.study_track_subjects
SET weekly_target = 21
WHERE area = 'Conhecimentos Específicos' AND cargo IS NOT NULL AND weekly_target > 21;

-- D. Horário do Radar: só o horário (cron.alter_job), sem tocar no comando que lê o Vault nem em
--    `active` (religar é passo separado, depois de 11/12).
DO $outer$
DECLARE
  v_job bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron ausente: horário do radar não alterado.';
    RETURN;
  END IF;
  SELECT jobid INTO v_job FROM cron.job WHERE jobname = 'radar-concursos';
  IF v_job IS NULL THEN
    RAISE NOTICE 'job radar-concursos não existe: crie-o pela migration 20261117120000.';
    RETURN;
  END IF;
  PERFORM cron.alter_job(v_job, schedule := '17 6 * * *');
END
$outer$;
