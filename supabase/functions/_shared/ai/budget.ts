/**
 * Teto mensal de créditos do Lovable para os jobs automáticos de IA (fábrica de questões e
 * Radar de Concursos). Decisão do dono (30/11/2026): esses jobs gastam no máximo 25% dos
 * créditos mensais, num ritmo estável ao longo do ciclo, para o saldo nunca acabar antes da
 * renovação e travar o Mentor e a discursiva dos alunos.
 *
 * Como funciona:
 *  - o ciclo vai do dia de renovação (`billingDay`, 00:00 UTC) até o mesmo dia do mês seguinte;
 *  - o gasto vem dos tokens de `ai_runs` (RPC ai_tokens_since) convertidos em créditos por
 *    `creditsPerMillionTokens` (calibrado pela aba Usage do Lovable: 27,04 créditos em ~4,3 M de
 *    tokens em 11/2026). Se `ai_runs` contar mais tokens que o Lovable, a estimativa só fica
 *    mais conservadora;
 *  - RITMO: até o fim do dia N do ciclo, o gasto pode chegar a `monthlyCredits × N / dias do ciclo`.
 *    Acima do ritmo, o cron espera o dia seguinte; no teto do mês, nada roda até a renovação.
 *
 * Configuração em platform_settings, chave `ai_background_budget` (só service_role lê):
 *   {"monthly_credits": 25, "credits_per_million_tokens": 6.3, "billing_day": 11}
 * Sem a linha, valem os padrões abaixo. Sem a RPC (migration 20261130130000 não aplicada),
 * loadBudgetStatus devolve null e quem chama não gera nada (falha fechada).
 */

export const BUDGET_SETTING_KEY = "ai_background_budget";
/** Funções cujo gasto entra no teto (o Mentor e a discursiva dos alunos ficam de fora). */
export const BACKGROUND_FUNCTIONS = ["generate-track-questions", "radar-concursos"] as const;

export interface BudgetConfig {
  /** Créditos por ciclo para os jobs automáticos (25% do plano). */
  monthlyCredits: number;
  /** Conversão de tokens (entrada + saída + raciocínio) em créditos. */
  creditsPerMillionTokens: number;
  /** Dia do mês em que os créditos do Lovable renovam. */
  billingDay: number;
}

/** 25% dos 100 créditos mensais do plano Pro; renovação no dia 11. */
export const DEFAULT_BUDGET: BudgetConfig = { monthlyCredits: 25, creditsPerMillionTokens: 6.3, billingDay: 11 };

const DAY_MS = 86_400_000;

const num = (v: unknown, fallback: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : Number.NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Lê a configuração gravada; valor ausente, inválido ou fora da faixa cai no padrão (ou no limite). */
export function parseBudgetConfig(value: unknown): BudgetConfig {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    monthlyCredits: num(v.monthly_credits, DEFAULT_BUDGET.monthlyCredits, 0, 10_000),
    creditsPerMillionTokens: num(v.credits_per_million_tokens, DEFAULT_BUDGET.creditsPerMillionTokens, 0.01, 1_000),
    billingDay: Math.round(num(v.billing_day, DEFAULT_BUDGET.billingDay, 1, 28)),
  };
}

/** Ciclo de cobrança que contém `now` (00:00 UTC do dia de renovação). */
export function billingCycle(now: number, billingDay: number): { start: number; end: number } {
  const d = new Date(now);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  if (d.getUTCDate() < billingDay) m -= 1;
  if (m < 0) {
    m = 11;
    y -= 1;
  }
  return { start: Date.UTC(y, m, billingDay), end: Date.UTC(y, m + 1, billingDay) };
}

export function creditsFromTokens(tokens: number, cfg: BudgetConfig): number {
  return (Math.max(0, tokens) / 1_000_000) * cfg.creditsPerMillionTokens;
}

export interface BudgetStatus {
  config: BudgetConfig;
  cycleStart: number;
  cycleEnd: number;
  /** Créditos estimados já gastos no ciclo pelos jobs automáticos. */
  spentCredits: number;
  /** Quanto o ritmo permite ter gasto até o fim de hoje. */
  paceCredits: number;
  /** Gasto abaixo do ritmo: o cron pode rodar. */
  withinPace: boolean;
  /** Teto do ciclo atingido: nada roda até a renovação. */
  exhausted: boolean;
  /** Créditos que ainda cabem hoje (ritmo − gasto, nunca negativo). */
  todayLeftCredits: number;
}

export function budgetStatus(tokensSpent: number, now: number, cfg: BudgetConfig): BudgetStatus {
  const { start, end } = billingCycle(now, cfg.billingDay);
  const days = Math.round((end - start) / DAY_MS);
  const dayOfCycle = Math.min(days, Math.floor((now - start) / DAY_MS) + 1);
  const spentCredits = creditsFromTokens(tokensSpent, cfg);
  const paceCredits = (cfg.monthlyCredits * dayOfCycle) / days;
  return {
    config: cfg,
    cycleStart: start,
    cycleEnd: end,
    spentCredits,
    paceCredits,
    withinPace: spentCredits < paceCredits,
    exhausted: spentCredits >= cfg.monthlyCredits,
    todayLeftCredits: Math.max(0, paceCredits - spentCredits),
  };
}

/** Tokens gastos numa lista de chamadas (telemetria ainda não gravada). */
export function tokensOf(rows: readonly { input_tokens: number | null; output_tokens: number | null; metadata?: Record<string, unknown> }[]): number {
  let total = 0;
  for (const r of rows) {
    const reasoning = r.metadata?.reasoning_tokens;
    total += (r.input_tokens ?? 0) + (r.output_tokens ?? 0) + (typeof reasoning === "number" ? reasoning : 0);
  }
  return total;
}

// deno-lint-ignore no-explicit-any
type Supabase = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Estado do teto agora; `null` se não deu para medir (quem chama não deve gastar IA). */
export async function loadBudgetStatus(supabase: Supabase, now = Date.now()): Promise<BudgetStatus | null> {
  try {
    const { data: setting, error: settingError } = await supabase
      .from("platform_settings").select("value").eq("key", BUDGET_SETTING_KEY).maybeSingle();
    // Linha ausente = padrões; consulta que falhou = configuração desconhecida (pode ser o 0 que
    // desliga os jobs): não mede, não gasta.
    if (settingError) {
      console.warn(`configuração do teto de IA ilegível: ${String(settingError.message).slice(0, 120)}`);
      return null;
    }
    const cfg = parseBudgetConfig(setting?.value);
    const { start } = billingCycle(now, cfg.billingDay);
    const { data, error } = await supabase.rpc("ai_tokens_since", {
      p_since: new Date(start).toISOString(),
      p_functions: [...BACKGROUND_FUNCTIONS],
    });
    if (error) {
      console.warn(`teto de IA indisponível: ${String(error.message).slice(0, 120)}`);
      return null;
    }
    const tokens = Number(data);
    if (!Number.isFinite(tokens)) return null;
    return budgetStatus(tokens, now, cfg);
  } catch {
    console.warn("teto de IA indisponível");
    return null;
  }
}

/** Execuções do cron do Radar por semana quando o gasto está acima do ritmo (decisão do dono, 30/11/2026). */
export const RADAR_OFF_PACE_WEEKLY_RUNS = 2;

/**
 * Tokens de uma execução do Radar no pior caso, limitada por RADAR_MAX_SOURCES e RADAR_MAX_EXTRACTIONS
 * (medido em 11/2026: Batedor ~3,2 mil por fonte; Analista de edital + Verificador ~10,3 mil por
 * extração; coordenadores ~1 mil por área). Com os padrões 8 e 8, ~122 mil (~0,8 crédito).
 */
export function radarRunEstimateTokens(maxSources: number, maxExtractions: number): number {
  return 3_500 * maxSources + 10_500 * maxExtractions + 10_000;
}

/** Rascunho de trilha: edital de até 200 mil caracteres para o Analista de banca e o Arquiteto. */
export const RADAR_DRAFT_ESTIMATE_TOKENS = 130_000;

/** A execução estimada cabe no que resta do ciclo? (reserva antes de admitir: o teto não estoura). */
export function fitsCycle(s: BudgetStatus, estimateCredits: number): boolean {
  return !s.exhausted && s.spentCredits + estimateCredits <= s.config.monthlyCredits;
}

/**
 * Pode o cron rodar uma execução de custo estimado `estimateCredits`? Só se couber no que resta do
 * ciclo. Cabendo também no ritmo de hoje, roda; acima do ritmo, só se rodou menos de
 * `offPaceWeeklyRuns` vezes nos últimos 7 dias.
 */
export function cronRunAllowed(
  s: BudgetStatus,
  cronRunsLast7Days: number,
  estimateCredits = 0,
  offPaceWeeklyRuns = RADAR_OFF_PACE_WEEKLY_RUNS,
): boolean {
  if (!fitsCycle(s, estimateCredits)) return false;
  if (s.spentCredits + estimateCredits <= s.paceCredits) return true;
  return cronRunsLast7Days < offPaceWeeklyRuns;
}

/** Resumo para a resposta da função e os logs (sem dado sensível). */
export function budgetSummary(s: BudgetStatus) {
  const r = (x: number) => Math.round(x * 100) / 100;
  return {
    monthly_credits: s.config.monthlyCredits,
    spent_credits: r(s.spentCredits),
    pace_credits: r(s.paceCredits),
    within_pace: s.withinPace,
    exhausted: s.exhausted,
    cycle_start: new Date(s.cycleStart).toISOString().slice(0, 10),
    cycle_end: new Date(s.cycleEnd).toISOString().slice(0, 10),
  };
}
