import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { canAttempt, estimateSubjectTokens, MAX_CATCH_UP, missingToday, runPool, tallyRuns, windowStartMs } from "./schedule.ts";

const DAY = 86_400_000;
const TODAY = Date.parse("2026-11-30T00:00:00-04:00");
const at = (daysAgo: number, hour = 1) => new Date(TODAY - daysAgo * DAY + hour * 3_600_000).toISOString();
const run = (subject: string, inserted: number, daysAgo: number, hour = 1) => ({ subject_id: subject, inserted, created_at: at(daysAgo, hour) });

Deno.test("schedule: soma 7 dias por matéria e separa hoje (publicadas e tentativas)", () => {
  const t = tallyRuns([
    run("a", 3, 0), run("a", 0, 0, 2), run("a", 5, 1), run("a", 3, 6),
    run("a", 9, 7), // fora da janela (8º dia)
    run("b", 2, 3),
  ], TODAY);
  assertEquals(t.get("a"), { window: 11, today: 3, attemptsToday: 2 });
  assertEquals(t.get("b"), { window: 2, today: 0, attemptsToday: 0 });
  assertEquals(windowStartMs(TODAY), TODAY - 6 * DAY);
});

Deno.test("schedule: excedente de ontem abate a meta de hoje; falta é compensada com teto", () => {
  // Semana em dia (21 = 3 × 7): nada a pedir.
  assertEquals(missingToday(3, { window: 21, today: 0, attemptsToday: 0 }), 0);
  // Ontem saíram 5 em vez de 3 e hoje nada ainda: faltam 3 − 2 = 1 na janela (21 − 20).
  assertEquals(missingToday(3, { window: 20, today: 0, attemptsToday: 0 }), 1);
  // Matéria nova ou dias sem geração: compensa, mas no máximo meta + MAX_CATCH_UP por dia.
  assertEquals(missingToday(3), 3 + MAX_CATCH_UP);
  assertEquals(missingToday(6, { window: 30, today: 0, attemptsToday: 0 }), 6 + MAX_CATCH_UP);
  assertEquals(missingToday(3, { window: 40, today: 0, attemptsToday: 0 }), 0);
});

Deno.test("schedule: cron repete no dia só quem não publicou nada, até o teto", () => {
  const cron = { manual: false, maxAttemptsPerDay: 2 };
  assert(canAttempt(undefined, cron));
  assert(canAttempt({ window: 18, today: 0, attemptsToday: 1 }, cron)); // falhou por inteiro: repescagem
  assert(!canAttempt({ window: 20, today: 2, attemptsToday: 1 }, cron)); // parcial: fica para amanhã
  assert(!canAttempt({ window: 18, today: 0, attemptsToday: 2 }, cron)); // teto de tentativas
  assert(canAttempt({ window: 18, today: 0, attemptsToday: 5 }, { manual: true, maxAttemptsPerDay: 2 })); // admin
});

Deno.test("schedule: pool respeita a concorrência e não começa matéria sem tempo", async () => {
  let clock = 0;
  let running = 0;
  let peak = 0;
  const { results, skipped } = await runPool(
    [1, 2, 3, 4, 5, 6, 7],
    async (n) => {
      running += 1;
      peak = Math.max(peak, running);
      await Promise.resolve();
      clock += 30; // cada matéria "leva" 30 unidades de tempo
      running -= 1;
      return n;
    },
    { concurrency: 3, deadline: 100, minStartMs: 50, now: () => clock },
  );
  assertEquals(peak, 3);
  // Começam enquanto faltam ≥ 50 até o prazo (relógio < 50): as 3 primeiras e mais uma.
  assertEquals(results.length + skipped.length, 7);
  assert(skipped.length >= 2);
  assertEquals([...results, ...skipped].sort(), [1, 2, 3, 4, 5, 6, 7]);
});

Deno.test("schedule: pool vazio não chama o trabalho", async () => {
  const { results, skipped } = await runPool([], () => Promise.reject(new Error("não deveria")), {
    concurrency: 6, deadline: 1, minStartMs: 0, now: () => 0,
  });
  assertEquals(results, []);
  assertEquals(skipped, []);
});

Deno.test("schedule: canStart recusa um item e o pool segue com os outros", async () => {
  const { results, skipped } = await runPool([1, 2, 3, 4], (n) => Promise.resolve(n), {
    concurrency: 2, deadline: 1_000, minStartMs: 0, now: () => 0, canStart: (n) => n % 2 === 1,
  });
  assertEquals(results.sort(), [1, 3]);
  assertEquals(skipped.sort(), [2, 4]);
});

Deno.test("schedule: estimativa de tokens cresce com o pedido e com a legislação local", () => {
  assertEquals(estimateSubjectTokens(3, false), 14_000);
  assert(estimateSubjectTokens(6, false) > estimateSubjectTokens(3, false));
  assertEquals(estimateSubjectTokens(3, true) - estimateSubjectTokens(3, false), 10_000);
});
