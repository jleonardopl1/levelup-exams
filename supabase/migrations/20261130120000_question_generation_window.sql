-- =============================================================================
-- Fábrica de questões: de 24 disparos espalhados em 4 h para 2 disparos em lote.
--
-- Antes: '*/10 5-8 * * *' (a cada 10 min, 05:00–08:50 UTC = 24 disparos/dia), até 3
-- matérias por disparo. Medição em produção (23–30/11/2026): as 19 matérias terminavam
-- até 06:20 UTC; os ~16 disparos seguintes não tinham o que gerar e só acordavam o banco.
--
-- Agora: 05:00 e 05:20 UTC (01:00 e 01:20 em Cuiabá). A função processa TODAS as matérias
-- pendentes num lote (QUESTION_SUBJECT_CONCURRENCY em paralelo, enquanto houver tempo para
-- um pipeline inteiro); o disparo das 05:20 é a repescagem de quem ficou sem tempo ou
-- falhou por inteiro. Rodada parcial não se repete: a meta é medida em janela de 7 dias e
-- o que faltou entra na conta do dia seguinte (generate-track-questions/schedule.ts).
--
-- Só o horário muda (cron.alter_job): o comando do job, que lê o Vault, fica como está —
-- a ferramenta de migration do Lovable recusa SQL que lê o Vault (rules/stack/sql-rls.md).
-- Idempotente; sem pg_cron ou sem o job, só avisa.
--
-- Ordem de publicação: publique a generate-track-questions desta versão ANTES (ou junto).
-- A versão antiga processa só 3 matérias por disparo e, com 2 disparos, deixaria 13 sem gerar.
-- =============================================================================

DO $outer$
DECLARE
  v_job bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron ausente: agendamento da geração de questões não alterado.';
    RETURN;
  END IF;

  SELECT jobid INTO v_job FROM cron.job WHERE jobname = 'generate-track-questions';
  IF v_job IS NULL THEN
    RAISE NOTICE 'job generate-track-questions não existe: crie-o pela migration 20261110130200.';
    RETURN;
  END IF;

  PERFORM cron.alter_job(v_job, schedule := '0,20 5 * * *');
END
$outer$;
