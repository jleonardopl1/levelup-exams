import { assert, assertAlmostEquals, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import {
  billingCycle,
  budgetStatus,
  creditsFromTokens,
  cronRunAllowed,
  DEFAULT_BUDGET,
  fitsCycle,
  loadBudgetStatus,
  parseBudgetConfig,
  radarRunEstimateTokens,
  tokensOf,
} from "./budget.ts";

const cfg = DEFAULT_BUDGET; // 25 créditos, 6,3 por milhão de tokens, renovação no dia 11
const at = (iso: string) => Date.parse(iso);

Deno.test("teto: ciclo vai do dia 11 ao dia 11 seguinte, virando o ano", () => {
  assertEquals(billingCycle(at("2026-11-30T12:00:00Z"), 11), { start: at("2026-11-11T00:00:00Z"), end: at("2026-12-11T00:00:00Z") });
  assertEquals(billingCycle(at("2026-12-11T00:00:00Z"), 11).start, at("2026-12-11T00:00:00Z"));
  assertEquals(billingCycle(at("2027-01-05T08:00:00Z"), 11), { start: at("2026-12-11T00:00:00Z"), end: at("2027-01-11T00:00:00Z") });
});

Deno.test("teto: ritmo estável — no 1º dia cabe 1/31 do ciclo de dezembro; acima disso o cron espera", () => {
  const day1 = at("2026-12-11T05:00:00Z");
  const fresh = budgetStatus(0, day1, cfg);
  assertAlmostEquals(fresh.paceCredits, 25 / 31, 1e-9); // 11/12 a 11/01: 31 dias
  assert(fresh.withinPace && !fresh.exhausted);
  assertAlmostEquals(fresh.todayLeftCredits, 25 / 31, 1e-9);

  // 200 mil tokens = 1,26 crédito: acima do ritmo do 1º dia, ainda longe do teto.
  const over = budgetStatus(200_000, day1, cfg);
  assert(!over.withinPace && !over.exhausted);
  assertEquals(over.todayLeftCredits, 0);

  // No 2º dia o ritmo libera de novo (2/31 do ciclo = 1,61).
  assert(budgetStatus(200_000, at("2026-12-12T05:00:00Z"), cfg).withinPace);
});

Deno.test("teto: ciclo de novembro já estourado bloqueia até a renovação de 11/12", () => {
  const spent = 6_000_000; // ~38 créditos estimados
  const nov30 = budgetStatus(spent, at("2026-11-30T05:00:00Z"), cfg);
  assert(nov30.exhausted && !nov30.withinPace);
  // No novo ciclo, o gasto de novembro não conta (a RPC soma desde o início do ciclo).
  assert(budgetStatus(0, at("2026-12-11T05:00:00Z"), cfg).withinPace);
});

Deno.test("teto: monthly_credits = 0 desliga os jobs; config inválida cai no padrão", () => {
  assert(budgetStatus(0, at("2026-12-20T05:00:00Z"), parseBudgetConfig({ monthly_credits: 0 })).exhausted);
  assertEquals(parseBudgetConfig(null), cfg);
  assertEquals(parseBudgetConfig({ monthly_credits: "50", billing_day: 31 }), { ...cfg, billingDay: 28 });
  assertEquals(parseBudgetConfig({ monthly_credits: 50, credits_per_million_tokens: 4 }).monthlyCredits, 50);
});

Deno.test("teto: Radar — no ritmo roda; fora do ritmo, até 2 por semana; no teto, nunca", () => {
  const onPace = budgetStatus(0, at("2026-12-15T06:00:00Z"), cfg);
  const offPace = budgetStatus(1_000_000, at("2026-12-12T06:00:00Z"), cfg); // 6,3 > 1,61
  const exhausted = budgetStatus(5_000_000, at("2026-12-20T06:00:00Z"), cfg);
  assert(cronRunAllowed(onPace, 9));
  assert(cronRunAllowed(offPace, 1));
  assert(!cronRunAllowed(offPace, 2));
  assert(!cronRunAllowed(exhausted, 0));
});

Deno.test("teto: execução só entra se o custo estimado couber no que resta (achado do Codex no #42)", () => {
  const est = creditsFromTokens(radarRunEstimateTokens(8, 8), cfg); // ~122 mil tokens = ~0,77 crédito
  assertAlmostEquals(est, 0.77, 0.01);
  // 24,998 de 25 créditos: abaixo do teto, mas uma execução inteira não cabe.
  const almost = budgetStatus(3_968_000, at("2027-01-10T06:00:00Z"), cfg);
  assert(!almost.exhausted);
  assert(!fitsCycle(almost, est));
  assert(!cronRunAllowed(almost, 0, est));
  // Cabe no ciclo mas não no ritmo de hoje: vale a regra das 2 por semana.
  const offPace = budgetStatus(300_000, at("2026-12-12T06:00:00Z"), cfg); // 1,89 > ritmo 1,61
  assert(fitsCycle(offPace, est));
  assert(cronRunAllowed(offPace, 1, est) && !cronRunAllowed(offPace, 2, est));
  // No ritmo só se gasto + estimativa couberem no ritmo do dia.
  const onPace = budgetStatus(0, at("2026-12-15T06:00:00Z"), cfg); // ritmo de 5 dias = 4,03
  assert(cronRunAllowed(onPace, 9, est));
});

Deno.test("teto: tokens da telemetria somam entrada, saída e raciocínio", () => {
  assertEquals(tokensOf([
    { input_tokens: 100, output_tokens: 50, metadata: { reasoning_tokens: 25 } },
    { input_tokens: null, output_tokens: null, metadata: { operation: "invoke_workflow" } },
    { input_tokens: 10, output_tokens: 5 },
  ]), 190);
  assertAlmostEquals(creditsFromTokens(4_300_000, cfg), 27.09, 0.01);
});

Deno.test("teto: sem a RPC (migration não aplicada) devolve null — quem chama não gasta IA", async () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: () => Promise.resolve({ data: null }) };
  const supabase = {
    from: () => chain,
    rpc: () => Promise.resolve({ data: null, error: { message: "function ai_tokens_since does not exist" } }),
  };
  assertEquals(await loadBudgetStatus(supabase), null);

  // Configuração ilegível: não cai no padrão de 25 (poderia ser o 0 que desliga os jobs).
  const failing = { select: () => failing, eq: () => failing, maybeSingle: () => Promise.resolve({ data: null, error: { message: "timeout" } }) };
  const settingsDown = { from: () => failing, rpc: () => Promise.resolve({ data: 0, error: null }) };
  assertEquals(await loadBudgetStatus(settingsDown), null);

  const ok = { from: () => chain, rpc: () => Promise.resolve({ data: 1_000_000, error: null }) };
  const s = await loadBudgetStatus(ok, at("2026-12-12T05:00:00Z"));
  assertAlmostEquals(s!.spentCredits, 6.3, 1e-9);
});
