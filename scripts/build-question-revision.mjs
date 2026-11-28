#!/usr/bin/env node
/**
 * Migration de revisão de questões JÁ PUBLICADAS de uma trilha (autorais e ia_diaria).
 *
 *   node scripts/build-question-revision.mjs camara-cuiaba-2026 \
 *     --base 2442cf4 --batch 2026-11-24 \
 *     --out 20261128120000_revisao_pistas_cmc26.sql   (--base: git-ref antes da revisão)
 *
 * Autorais: compara content/trilhas/<slug>/questions/*.json com a versão de `--base` (mesma
 * quantidade e ordem de questões, mesmo gabarito). Para cada questão reescrita:
 *   - grava `k` (chave de ordem = 16 primeiros caracteres do content_hash publicado) no JSON,
 *     para o seed continuar embaralhando como no banco;
 *   - gera UPDATE que só casa com a linha que ainda tem a versão antiga (content_hash + md5 da
 *     ordem exata das alternativas) e grava o texto novo NA MESMA POSIÇÃO.
 * Lotes diários (diarias/) não entram: não estavam publicados quando a revisão foi feita
 * (o seed regenerado já os traz revisados).
 *
 * ia_diaria: lê content/trilhas/<slug>/revisoes/<batch>/ia_diaria/*.json (formato em
 * rules/stack/content-questions.md) e gera UPDATE por id + content_hash atual, e inativações.
 *
 * Por fim: função public.question_length_cue (mesma régua de length-cue.ts) e rede de
 * segurança — questão ia_diaria ativa que ainda tenha pista de tamanho é inativada.
 *
 * A posição importa: user_question_attempts.selected_index e mock_exam_items.selected_index
 * guardam o ÍNDICE que o aluno marcou. Por isso nada é reordenado e o gabarito não muda.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LENGTH_CUE } from "../supabase/functions/generate-track-questions/length-cue.ts";
import { questionFlaws } from "./audit-questions.mjs";
import { citesOptionLetters } from "../supabase/functions/generate-track-questions/quality.ts";
import { altsMd5, contentHash, formatContentJson, isFixed, norm, publishedOrder, sql, sqlArr } from "./lib/track-content.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const slug = args[0] && !args[0].startsWith("--") ? args[0] : "camara-cuiaba-2026";
const base = opt("--base");
const batch = opt("--batch");
const outName = opt("--out");
if (!base || !batch || !outName) {
  console.error("uso: build-question-revision.mjs <trilha> --base <git-ref> --batch <AAAA-MM-DD> --out <arquivo.sql>");
  process.exit(2);
}

const dir = join(root, "content", "trilhas", slug);
const errors = [];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HASH = /^[0-9a-f]{64}$/;

function gitShow(rel) {
  return execFileSync("git", ["-C", root, "show", `${base}:${rel}`], { encoding: "utf8", maxBuffer: 1 << 28 });
}

function checkItem(where, q, a, c, e, minStem = 20) {
  if (typeof q !== "string" || q.trim().length < minStem) errors.push(`${where}: enunciado curto`);
  if (!Array.isArray(a) || a.length !== 4 || a.some((x) => typeof x !== "string" || !x.trim() || x.length > 600)) {
    errors.push(`${where}: precisa de 4 alternativas de até 600 caracteres`);
    return false;
  }
  if (new Set(a.map(norm)).size !== 4) errors.push(`${where}: alternativas repetidas`);
  if (!Number.isInteger(c) || c < 0 || c > 3) errors.push(`${where}: gabarito inválido`);
  if (typeof e !== "string" || e.trim().length < 30) errors.push(`${where}: explicação curta`);
  for (const f of questionFlaws({ enunciado: q, alternativas: a, correta: c })) errors.push(`${where}: ${f}`);
  return true;
}

// ---------------------------------------------------------------------------
// Autorais
// ---------------------------------------------------------------------------
const autoral = []; // { file, rows: [...] }
const rewrittenFiles = [];
for (const file of readdirSync(join(dir, "questions")).filter((f) => f.endsWith(".json")).sort()) {
  const rel = `content/trilhas/${slug}/questions/${file}`;
  const old = JSON.parse(gitShow(rel));
  const cur = JSON.parse(readFileSync(join(root, rel), "utf8"));
  if (old.questions.length !== cur.questions.length) {
    errors.push(`${file}: quantidade de questões mudou (${old.questions.length} → ${cur.questions.length}); revisão exige a mesma ordem`);
    continue;
  }
  const rows = [];
  let stamped = false;
  cur.questions.forEach((nq, i) => {
    const oq = old.questions[i];
    const where = `${file}#${i + 1}`;
    const oldHash = contentHash(oq.q, oq.a);
    const newHash = contentHash(nq.q, nq.a);
    if (oldHash === newHash && oq.e === nq.e && oq.t === nq.t && oq.d === nq.d) return;
    if (nq.c !== oq.c) errors.push(`${where}: gabarito mudou (${oq.c} → ${nq.c}); revisão mantém a posição da correta`);
    if (!checkItem(where, nq.q, nq.a, nq.c, nq.e, 15)) return;
    const orderOld = publishedOrder(oq, oldHash);
    const oldIdentity = !oq.k && isFixed(oq);
    if (!oldIdentity && oldHash !== newHash) {
      // Publicada embaralhada: grava a chave de ordem para o seed manter a mesma ordem.
      const key = (oq.k || oldHash).slice(0, 16);
      if (nq.k && nq.k !== key) errors.push(`${where}: chave de ordem k diferente da publicada (${nq.k} ≠ ${key})`);
      if (!nq.k) {
        nq.k = key;
        stamped = true;
      }
    } else if (oldIdentity && !isFixed(nq)) {
      // Publicada na ordem original (fixa) e o texto novo deixou de casar NO_SHUFFLE: fixa explícita.
      nq.fixa = true;
      stamped = true;
    }
    // O seed (que embaralha por k) tem de dar a mesma ordem que o banco já tem.
    const orderNew = publishedOrder(nq, newHash);
    if (orderNew.join() !== orderOld.join()) errors.push(`${where}: ordem do seed diverge da publicada`);
    rows.push({
      oldHash,
      oldMd5: altsMd5(orderOld.map((k) => oq.a[k])),
      newHash,
      enunciado: nq.q,
      alternativas: orderOld.map((k) => nq.a[k]),
      correta: orderOld.indexOf(nq.c),
      explicacao: nq.e,
      topico: nq.t,
      dificuldade: nq.d,
    });
  });
  if (stamped) rewrittenFiles.push({ path: join(root, rel), data: cur, raw: readFileSync(join(root, rel), "utf8") });
  if (rows.length) autoral.push({ file, rows });
}

// ---------------------------------------------------------------------------
// ia_diaria (produção)
// ---------------------------------------------------------------------------
const ia = []; // { file, rows, off }
const seenIds = new Set();
const iaDir = join(dir, "revisoes", batch, "ia_diaria");
if (existsSync(iaDir)) {
  for (const file of readdirSync(iaDir).filter((f) => f.endsWith(".json")).sort()) {
    const data = JSON.parse(readFileSync(join(iaDir, file), "utf8"));
    const rows = [];
    const off = [];
    for (const [i, r] of (data.questions || []).entries()) {
      const where = `revisoes/${batch}/ia_diaria/${file}#${i + 1}`;
      if (!UUID.test(r.id || "") || !HASH.test(r.hash || "")) {
        errors.push(`${where}: id ou hash inválido`);
        continue;
      }
      if (seenIds.has(r.id)) errors.push(`${where}: id repetido`);
      seenIds.add(r.id);
      if (!checkItem(where, r.q, r.a, r.c, r.e)) continue;
      rows.push({
        id: r.id,
        oldHash: r.hash,
        newHash: contentHash(r.q, r.a),
        enunciado: r.q,
        alternativas: r.a.map((x) => x.trim()),
        correta: r.c,
        explicacao: r.e,
        topico: typeof r.t === "string" && r.t.trim() ? r.t.trim() : null,
      });
    }
    for (const [i, r] of (data.inativar || []).entries()) {
      const where = `revisoes/${batch}/ia_diaria/${file} inativar#${i + 1}`;
      if (!UUID.test(r.id || "") || !HASH.test(r.hash || "") || !r.motivo) {
        errors.push(`${where}: id, hash ou motivo inválido`);
        continue;
      }
      if (seenIds.has(r.id)) errors.push(`${where}: id repetido (já revisado ou inativado)`);
      seenIds.add(r.id);
      off.push({ id: r.id, hash: r.hash, motivo: r.motivo });
    }
    ia.push({ file, rows, off });
  }
}

// ---------------------------------------------------------------------------
// Banco antigo (anterior às trilhas, sem arquivo em content/): casadas pelo texto exato.
// ---------------------------------------------------------------------------
const LEGACY = [
  {
    enunciado: "Qual é o quórum para aprovação de emenda constitucional?",
    antes: ["Maioria simples", "Maioria absoluta", "2/3 dos membros", "3/5 dos membros em dois turnos"],
    correta: 3,
    alternativas: ["Maioria simples, em turno único", "Maioria absoluta, em turno único", "2/3 dos membros, em dois turnos", "3/5 dos membros, em dois turnos"],
    explicacao:
      "Art. 60, § 2º, da CF: a proposta de emenda é discutida e votada em cada Casa do Congresso Nacional, em dois turnos, e aprovada se obtiver, em ambos, três quintos dos votos dos respectivos membros. Maioria simples em turno único é a regra das leis ordinárias; maioria absoluta, a das leis complementares (art. 69); e dois terços em dois turnos é o quórum da Lei Orgânica do Município (art. 29).",
  },
];
for (const [i, l] of LEGACY.entries()) checkItem(`banco antigo #${i + 1}`, l.enunciado, l.alternativas, l.correta, l.explicacao);

// Só explicação (ia_diaria cuja explicação cita letra): revisoes/<batch>/ia_explicacoes/*.json.
// Questão que também foi reescrita por inteiro fica só com a reescrita (que já traz explicação nova).
const iaExp = [];
let expSkipped = 0;
const expDir = join(dir, "revisoes", batch, "ia_explicacoes");
if (existsSync(expDir)) {
  for (const file of readdirSync(expDir).filter((f) => f.endsWith(".json")).sort()) {
    const data = JSON.parse(readFileSync(join(expDir, file), "utf8"));
    const rows = [];
    for (const [i, r] of (data.questions || []).entries()) {
      const where = `revisoes/${batch}/ia_explicacoes/${file}#${i + 1}`;
      if (!UUID.test(r.id || "") || !HASH.test(r.hash || "")) {
        errors.push(`${where}: id ou hash inválido`);
        continue;
      }
      if (typeof r.e !== "string" || r.e.trim().length < 30) errors.push(`${where}: explicação curta`);
      if (citesOptionLetters(r.e || "")) errors.push(`${where}: a explicação ainda cita letra`);
      if (seenIds.has(r.id)) {
        expSkipped++;
        continue;
      }
      seenIds.add(r.id);
      rows.push({ id: r.id, oldHash: r.hash, explicacao: r.e });
    }
    iaExp.push({ file, rows });
  }
}

if (errors.length) {
  console.error(`Revisão inválida (${errors.length}):\n - ${errors.slice(0, 300).join("\n - ")}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// SQL
// ---------------------------------------------------------------------------
const L = LENGTH_CUE;
const out = [];
out.push(`-- GERADO por scripts/build-question-revision.mjs (trilha ${slug}, base ${base}, lote ${batch}). NAO EDITE A MAO.`);
out.push("-- Revisão de pistas de forma: a alternativa correta se destacava pelo tamanho (mais longa e");
out.push("-- detalhada que as erradas). Texto novo NA MESMA POSIÇÃO e com o mesmo gabarito, porque");
out.push("-- user_question_attempts.selected_index e mock_exam_items.selected_index guardam o índice marcado.");
out.push("-- Idempotente e tolerante à ordem: cada linha só muda se o banco ainda tiver a versão antiga.");
out.push("");
out.push(`-- Régua de pista de tamanho (espelho de supabase/functions/generate-track-questions/length-cue.ts).
CREATE OR REPLACE FUNCTION public.question_length_cue(p_alternativas text[], p_correta integer)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  WITH l AS (
    SELECT (u.i - 1)::integer AS idx, length(btrim(regexp_replace(u.a, '\\s+', ' ', 'g'))) AS n
    FROM unnest(p_alternativas) WITH ORDINALITY AS u(a, i)
  ), s AS (
    SELECT max(n) FILTER (WHERE idx = p_correta) AS c,
           max(n) FILTER (WHERE idx <> p_correta) AS mx,
           min(n) FILTER (WHERE idx <> p_correta) AS mn,
           avg(n) FILTER (WHERE idx <> p_correta) AS av
    FROM l
  )
  SELECT coalesce(
       (c > mx AND c > ${L.overLongestRatio} * mx AND c - mx >= ${L.overLongestChars})
    OR (c > ${L.overAverageRatio} * av AND c - av >= ${L.overAverageChars})
    OR (c < mn AND c < ${L.underShortestRatio} * mn AND mn - c >= ${L.underShortestChars}), false)
  FROM s
$$;

COMMENT ON FUNCTION public.question_length_cue(text[], integer) IS
  'true quando o tamanho da alternativa correta entrega a resposta (regras A/B/C de length-cue.ts).';
REVOKE ALL ON FUNCTION public.question_length_cue(text[], integer) FROM PUBLIC, anon, authenticated;
`);

let nAutoral = 0;
for (const { file, rows } of autoral) {
  nAutoral += rows.length;
  out.push(`-- Autorais: ${file} (${rows.length} questões)`);
  out.push(`UPDATE public.questions AS q
SET enunciado = r.enunciado, alternativas = r.alternativas, correta = r.correta, explicacao = r.explicacao,
    topico = r.topico, dificuldade = r.dificuldade, content_hash = r.new_hash
FROM (VALUES
${rows.map((r) => `  (${sql(r.oldHash)}, ${sql(r.oldMd5)}, ${sql(r.newHash)}, ${sql(r.enunciado)},\n   ${sqlArr(r.alternativas)}, ${r.correta}, ${sql(r.explicacao)}, ${sql(r.topico)}, ${sql(r.dificuldade)})`).join(",\n")}
) AS r(old_hash, old_md5, new_hash, enunciado, alternativas, correta, explicacao, topico, dificuldade)
WHERE q.content_hash = r.old_hash
  AND q.origem = 'autoral'
  AND md5(array_to_string(q.alternativas, chr(31))) = r.old_md5
  AND NOT EXISTS (SELECT 1 FROM public.questions x WHERE x.content_hash = r.new_hash AND x.id <> q.id);
`);
}

if (nAutoral) {
  const pairs = autoral.flatMap(({ rows }) => rows).filter((r) => r.oldHash !== r.newHash);
  out.push(`-- Seed regenerado aplicado ANTES desta revisão: a versão nova entrou como linha própria;
-- a antiga (ainda com pista) sai de circulação.
UPDATE public.questions AS q SET is_active = false
FROM (VALUES
${pairs.map((r) => `  (${sql(r.oldHash)}, ${sql(r.newHash)})`).join(",\n")}
) AS r(old_hash, new_hash)
WHERE q.content_hash = r.old_hash AND q.origem = 'autoral' AND q.is_active
  AND EXISTS (SELECT 1 FROM public.questions x WHERE x.content_hash = r.new_hash);
`);
}

out.push(`-- Banco antigo (anterior às trilhas): casada pelo texto e pela ordem exatos; mesma posição.
${LEGACY.map((l) => `UPDATE public.questions
SET alternativas = ${sqlArr(l.alternativas)}, explicacao = ${sql(l.explicacao)}, content_hash = ${sql(contentHash(l.enunciado, l.alternativas))}
WHERE enunciado = ${sql(l.enunciado)} AND alternativas = ${sqlArr(l.antes)} AND correta = ${l.correta}
  AND NOT EXISTS (SELECT 1 FROM public.questions x WHERE x.content_hash = ${sql(contentHash(l.enunciado, l.alternativas))});`).join("\n")}
`);

let nExp = 0;
for (const { file, rows } of iaExp) {
  if (!rows.length) continue;
  nExp += rows.length;
  out.push(`-- ia_diaria, só explicação (citava alternativa pela letra): ${file} (${rows.length})
UPDATE public.questions AS q SET explicacao = r.explicacao
FROM (VALUES
${rows.map((r) => `  (${sql(r.id)}::uuid, ${sql(r.oldHash)}, ${sql(r.explicacao)})`).join(",\n")}
) AS r(id, old_hash, explicacao)
WHERE q.id = r.id AND q.content_hash = r.old_hash AND q.origem = 'ia_diaria';
`);
}

let nIa = 0, nOff = 0;
for (const { file, rows, off } of ia) {
  if (rows.length) {
    nIa += rows.length;
    out.push(`-- ia_diaria: ${file} (${rows.length} reescritas)`);
    out.push(`UPDATE public.questions AS q
SET enunciado = r.enunciado, alternativas = r.alternativas, explicacao = r.explicacao,
    topico = coalesce(r.topico, q.topico), content_hash = r.new_hash
    -- correta não muda: a posição de cada alternativa é a mesma (conferido no WHERE)
FROM (VALUES
${rows.map((r) => `  (${sql(r.id)}::uuid, ${sql(r.oldHash)}, ${sql(r.newHash)}, ${sql(r.enunciado)},\n   ${sqlArr(r.alternativas)}, ${r.correta}, ${sql(r.explicacao)}, ${sql(r.topico)})`).join(",\n")}
) AS r(id, old_hash, new_hash, enunciado, alternativas, correta, explicacao, topico)
WHERE q.id = r.id
  AND q.content_hash = r.old_hash
  AND q.correta = r.correta
  AND q.origem = 'ia_diaria'
  AND NOT EXISTS (SELECT 1 FROM public.questions x WHERE x.content_hash = r.new_hash AND x.id <> q.id);
`);
  }
  if (off.length) {
    nOff += off.length;
    out.push(`-- ia_diaria: ${file} (${off.length} inativadas)
${off.map((r) => `--   ${r.id}: ${r.motivo.replace(/\s+/g, " ")}`).join("\n")}
UPDATE public.questions AS q SET is_active = false
FROM (VALUES
${off.map((r) => `  (${sql(r.id)}::uuid, ${sql(r.hash)})`).join(",\n")}
) AS r(id, old_hash)
WHERE q.id = r.id AND q.content_hash = r.old_hash AND q.origem = 'ia_diaria';
`);
  }
}

out.push(`-- Rede de segurança: questão da fábrica ainda ativa com pista de tamanho (gerada depois da
-- revisão ou cuja linha mudou no meio do caminho) sai de circulação. A fábrica já não publica
-- questão assim (portão em length-cue.ts).
DO $$
DECLARE
  v integer;
BEGIN
  UPDATE public.questions SET is_active = false
  WHERE origem = 'ia_diaria' AND is_active AND public.question_length_cue(alternativas, correta);
  GET DIAGNOSTICS v = ROW_COUNT;
  RAISE NOTICE 'revisao de pistas: % questoes da fabrica inativadas por pista de tamanho', v;
END $$;

-- Teto por matéria (${Math.round(100 * L.maxShareLongest)}%) nas questões da fábrica: se, depois das reescritas, a correta ainda
-- for a mais longa em mais de ${Math.round(100 * L.maxShareLongest)}% das ativas de uma matéria (n >= ${L.minSampleForShare}), saem de circulação as de maior
-- margem até voltar ao teto: com N ativas e L assim, k = ceil((L - ${L.maxShareLongest}N) / ${(1 - L.maxShareLongest).toFixed(2)}). Idempotente
-- (na segunda vez k <= 0). A fábrica nova já respeita o teto ao publicar (longestBudget).
DO $$
DECLARE
  v integer;
BEGIN
  WITH l AS (
    SELECT q.id, q.subject_id,
      length(btrim(regexp_replace(q.alternativas[q.correta + 1], '\\s+', ' ', 'g'))) AS c,
      (SELECT max(length(btrim(regexp_replace(u.a, '\\s+', ' ', 'g'))))
         FROM unnest(q.alternativas) WITH ORDINALITY AS u(a, i) WHERE u.i - 1 <> q.correta) AS mx
    FROM public.questions q
    WHERE q.origem = 'ia_diaria' AND q.is_active
  ), s AS (
    SELECT subject_id, count(*) AS n, count(*) FILTER (WHERE c > mx) AS longest
    FROM l GROUP BY subject_id HAVING count(*) >= ${L.minSampleForShare}
  ), ranked AS (
    SELECT l.id,
      row_number() OVER (PARTITION BY l.subject_id ORDER BY (l.c - l.mx)::numeric / nullif(l.mx, 0) DESC, l.id) AS rn,
      ceil((s.longest - ${L.maxShareLongest} * s.n) / ${(1 - L.maxShareLongest).toFixed(2)}) AS excess
    FROM l JOIN s USING (subject_id)
    WHERE l.c > l.mx
  )
  UPDATE public.questions q SET is_active = false
  FROM ranked r
  WHERE q.id = r.id AND r.rn <= r.excess;
  GET DIAGNOSTICS v = ROW_COUNT;
  RAISE NOTICE 'revisao de pistas: % questoes da fabrica inativadas pelo teto de correta mais longa por materia', v;
END $$;

DO $$
DECLARE
  v_autoral integer;
  v_ia integer;
  v_antigo integer;
  v_letra integer;
BEGIN
  SELECT count(*) FILTER (WHERE origem = 'autoral' AND subject_id IS NOT NULL),
         count(*) FILTER (WHERE origem = 'ia_diaria'),
         count(*) FILTER (WHERE subject_id IS NULL)
    INTO v_autoral, v_ia, v_antigo
  FROM public.questions
  WHERE is_active AND public.question_length_cue(alternativas, correta);
  RAISE NOTICE 'revisao de pistas: % autorais de trilha e % ia_diaria ativas ainda com pista (esperado: 0 e 0)', v_autoral, v_ia;
  RAISE NOTICE 'revisao de pistas: % questoes do banco antigo (sem materia, fora das trilhas) ainda com pista — revisar a parte', v_antigo;
  SELECT count(*) INTO v_letra FROM public.questions
  WHERE is_active AND origem = 'ia_diaria'
    AND (explicacao ~* '(alternativas?|letras?|op[cç](ão|ões)|assertivas?)\\s*\\(?[A-D]\\)?([^[:alnum:]]|$)'
         OR explicacao ~ '(^|[\\s(])\\(?[A-D]\\)\\s' OR explicacao ~ '\\m[A-D] e [A-D]\\M');
  RAISE NOTICE 'revisao de pistas: % questoes da fabrica com explicacao que ainda cita letra', v_letra;
END $$;
`);

writeFileSync(join(root, "supabase", "migrations", outName), out.join("\n"));
for (const { path, data, raw } of rewrittenFiles) writeFileSync(path, formatContentJson(data, raw));
console.log(`OK: ${nAutoral} autorais, ${nIa} ia_diaria reescritas, ${nExp} ia_diaria só com explicação nova (${expSkipped} já reescritas), ${nOff} ia_diaria inativadas -> supabase/migrations/${outName}`);
console.log(`Chave de ordem gravada em ${rewrittenFiles.length} arquivo(s) de conteúdo.`);
