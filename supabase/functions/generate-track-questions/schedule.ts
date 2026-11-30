/**
 * Planejamento diário da fábrica de questões (lógica pura, sem banco nem modelo).
 *
 * Meta em JANELA MÓVEL de 7 dias (horário de Cuiabá): a matéria deve ter recebido
 * `dailyTarget × 7` questões da fábrica nos últimos 7 dias, contando hoje. Assim:
 *  - questão aprovada além da meta do dia não é descartada: abate a necessidade dos
 *    dias seguintes (antes, ~21% das aprovadas eram jogadas fora depois de revisadas);
 *  - dia com menos questões é compensado nos seguintes, até `MAX_CATCH_UP` por dia
 *    (o elaborador tem prazo; lote grande demais estoura o tempo da chamada);
 *  - rodada parcial não é repetida no mesmo dia: o que faltou entra na conta de amanhã.
 *    Só a matéria que não publicou NADA hoje (falha do modelo, do revisor...) ganha
 *    nova tentativa, até `maxAttemptsPerDay` (contadas em question_generation_runs).
 *
 * A contagem vem de question_generation_runs (uma linha por tentativa, com `inserted`),
 * em uma consulta: ~25 linhas por dia, em vez de uma contagem em `questions` por matéria.
 */

export const WINDOW_DAYS = 7;
/** Questões a mais por dia para compensar dias abaixo da meta. */
export const MAX_CATCH_UP = 2;
/** Candidatas além do que falta: margem para as reprovações do portão e do revisor. */
export const CANDIDATE_MARGIN = 2;

const DAY_MS = 86_400_000;

export interface RunRow {
  subject_id: string;
  inserted: number | null;
  created_at: string;
}

export interface SubjectTally {
  /** Questões publicadas nos últimos WINDOW_DAYS dias (inclui hoje). */
  window: number;
  /** Questões publicadas hoje. */
  today: number;
  /** Tentativas registradas hoje (sucesso, parcial ou erro). */
  attemptsToday: number;
}

const EMPTY: SubjectTally = { window: 0, today: 0, attemptsToday: 0 };

/** Início da janela (epoch ms): meia-noite de hoje menos WINDOW_DAYS − 1 dias. */
export function windowStartMs(todayStartMs: number): number {
  return todayStartMs - (WINDOW_DAYS - 1) * DAY_MS;
}

/** Soma as tentativas da janela por matéria. Linhas fora da janela são ignoradas. */
export function tallyRuns(rows: RunRow[], todayStartMs: number): Map<string, SubjectTally> {
  const start = windowStartMs(todayStartMs);
  const out = new Map<string, SubjectTally>();
  for (const r of rows) {
    const at = Date.parse(r.created_at);
    if (!Number.isFinite(at) || at < start) continue;
    const inserted = Math.max(0, Number(r.inserted) || 0);
    const t = out.get(r.subject_id) ?? { ...EMPTY };
    t.window += inserted;
    if (at >= todayStartMs) {
      t.today += inserted;
      t.attemptsToday += 1;
    }
    out.set(r.subject_id, t);
  }
  return out;
}

/** Quantas questões pedir hoje: o que falta na janela, entre 0 e dailyTarget + MAX_CATCH_UP. */
export function missingToday(dailyTarget: number, tally: SubjectTally = EMPTY): number {
  const owed = dailyTarget * WINDOW_DAYS - tally.window;
  return Math.max(0, Math.min(owed, dailyTarget + MAX_CATCH_UP));
}

/**
 * Pode tentar hoje? Disparo do administrador sempre pode. No cron: primeira tentativa do dia,
 * ou nova tentativa só se nada foi publicado hoje e ainda houver tentativas.
 */
export function canAttempt(tally: SubjectTally = EMPTY, opts: { manual: boolean; maxAttemptsPerDay: number }): boolean {
  if (opts.manual || tally.attemptsToday === 0) return true;
  return tally.today === 0 && tally.attemptsToday < opts.maxAttemptsPerDay;
}

/**
 * Tokens que uma rodada da matéria deve gastar (elaborador, revisor e solucionador), para reservar
 * o teto antes de começar. Medido em 11/2026: ~12 mil com 3 pedidas e ~14 mil com 6; a legislação
 * local manda os fatos verificados a três agentes. Estimativa de propósito um pouco acima.
 */
export function estimateSubjectTokens(missing: number, grounded: boolean): number {
  return 9_000 + 1_000 * (missing + CANDIDATE_MARGIN) + (grounded ? 10_000 : 0);
}

/**
 * Executa `work` para cada item com no máximo `concurrency` em paralelo. Um item só começa
 * se ainda houver `minStartMs` até o prazo (tempo de um pipeline inteiro): matéria começada
 * sem tempo gastaria o elaborador e cairia no revisor. `canStart` (ex.: o teto de créditos)
 * pode recusar um item; os que não começam são devolvidos em `skipped`.
 */
export async function runPool<T, R>(
  items: T[],
  work: (item: T) => Promise<R>,
  opts: { concurrency: number; deadline: number; minStartMs: number; now: () => number; canStart?: (item: T) => boolean },
): Promise<{ results: R[]; skipped: T[] }> {
  const queue = [...items];
  const results: R[] = [];
  const skipped: T[] = [];
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift() as T;
      if (opts.deadline - opts.now() < opts.minStartMs) {
        skipped.push(item, ...queue.splice(0));
        return;
      }
      if (opts.canStart && !opts.canStart(item)) {
        skipped.push(item);
        continue;
      }
      results.push(await work(item));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency, items.length)) }, worker));
  return { results, skipped };
}
