// Valida a proposta SQL contra o schema real.
//   1. sobe um Postgres em memória (PGlite) com stubs mínimos do Supabase (auth, vault, cron, net);
//   2. aplica TODAS as migrations de supabase/migrations (inclui o seed de 1.091 questões da
//      trilha e 20261115120000_plus_features_v1.sql);
//   3. roda testes de fumaça com asserções sobre as funcionalidades Plus.
//
// Uso (na raiz do repo):
//   npm i --no-save @electric-sql/pglite@0.5.16
//   node docs/proposta-plus/validate.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootSupabaseDb, sqlHelpers } from '../../supabase/tests/pglite-supabase.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };

const PLUS_MIGRATION = '20261115120000_plus_features_v1.sql';
const fnSrc = async (db, name) => (await db.query(`SELECT prosrc FROM pg_proc WHERE proname = $1 AND pronamespace = 'public'::regnamespace`, [name])).rows[0].prosrc;
const FREE_CAP_MIGRATION = '20261204130000_limite_diario_free_no_servidor.sql';
let validateAnswerBefore = null;
let validateAnswerPlus = null;
const { db, failures: migrationFailures } = await bootSupabaseDb({
  onBeforeMigration: async (f, d) => {
    if (f === PLUS_MIGRATION) validateAnswerBefore = await fnSrc(d, 'validate_answer');
    if (f === FREE_CAP_MIGRATION) validateAnswerPlus = await fnSrc(d, 'validate_answer');
  },
});
for (const m of migrationFailures) { failures++; console.log(`FAIL  migration ${m}`); }
const { as, one, rpc } = sqlHelpers(db);
// Cada migration que redefine validate_answer só acrescenta o próprio bloco marcado "-- NOVO".
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const validateAnswerAfter = await fnSrc(db, 'validate_answer');
const withoutPlusBlock = validateAnswerPlus.replace(/\n\s*-- NOVO:[\s\S]*?END IF;\n/, '\n');
check(validateAnswerPlus !== validateAnswerBefore && norm(withoutPlusBlock) === norm(validateAnswerBefore),
  'validate_answer (Plus) = versão anterior + apenas a trava do simulado aberto');
const withoutCapBlock = validateAnswerAfter.replace(/\n\s*-- NOVO \(D19\):[\s\S]*?END IF;\n\s*END IF;\n/, '\n')
  .replace(/\n\s*v_free_daily_attempts constant integer := 35;/, '');
check(validateAnswerAfter !== validateAnswerPlus && norm(withoutCapBlock) === norm(validateAnswerPlus),
  'validate_answer (D19) = versão Plus + apenas o teto diário do Free');
console.log('todas as migrations aplicadas (inclui Plus v1)');

// ---------- Fixtures ----------
const mkUser = async (email) => (await one(`INSERT INTO auth.users(email) VALUES ($1) RETURNING id`, [email])).id;
const free = await mkUser('free@test.local');
const plus = await mkUser('plus@test.local');
const medio = await one(`SELECT m.id, m.track_id, t.exam_date FROM study_track_modules m JOIN study_tracks t ON t.id = m.track_id WHERE m.slug = 'nivel-medio'`);
const cargo = 'Técnico Legislativo';

// ---------- A. Simulado Oficial ----------
await as(free);
let t0 = Date.now();
const started = await rpc(`SELECT start_mock_exam($1, $2)`, [medio.id, cargo]);
const startMs = Date.now() - t0;
check(!!started.exam_id && started.resumed === false, `start_mock_exam cria simulado (${startMs} ms)`);
const exam = started.exam_id;

const items = (await db.query(`SELECT * FROM get_mock_exam($1)`, [exam])).rows;
check(items.length === 70, `70 questões no formato do edital (veio ${items.length})`);
const byArea = Object.fromEntries((await db.query(
  `SELECT area, count(*)::int n, count(DISTINCT question_id)::int d FROM mock_exam_items WHERE exam_id=$1 GROUP BY area`, [exam])).rows
  .map((r) => [r.area, r]));
check(byArea['Conhecimentos Básicos']?.n === 15 && byArea['Conhecimentos Gerais']?.n === 15 && byArea['Conhecimentos Específicos']?.n === 40,
  'distribuição por área 15/15/40');
check(Object.keys(items[0]).every((k) => !['correta', 'correct_index', 'explicacao'].includes(k)), 'get_mock_exam não expõe gabarito');
const spread = (await db.query(
  `SELECT s.name, count(*)::int n FROM mock_exam_items i JOIN questions q ON q.id=i.question_id JOIN subjects s ON s.id=q.subject_id
   WHERE i.exam_id=$1 AND i.area='Conhecimentos Básicos' GROUP BY s.name ORDER BY n DESC`, [exam])).rows;
check(spread.length === 4 && spread[0].n - spread.at(-1).n <= 1, `Básicos distribuídos entre as matérias: ${spread.map((r) => `${r.name}=${r.n}`).join(', ')}`);

// Outro aluno não enxerga o simulado.
await as(plus);
check((await db.query(`SELECT * FROM get_mock_exam($1)`, [exam])).rows.length === 0, 'outro aluno não lê o simulado alheio');
check((await rpc(`SELECT save_mock_answer($1, $2, 0)`, [exam, items[0].question_id])).error === 'not_found', 'outro aluno não responde o simulado alheio');

// Responde: acerta todas as Específicas e as Gerais, erra todas as Básicas -> deve reprovar por zerar área.
await as(free);
const key = Object.fromEntries((await db.query(`SELECT i.question_id, q.correta, i.area FROM mock_exam_items i JOIN questions q ON q.id=i.question_id WHERE exam_id=$1`, [exam])).rows
  .map((r) => [r.question_id, r]));
for (const it of items) {
  const k = key[it.question_id];
  const ans = k.area === 'Conhecimentos Básicos' ? (k.correta + 1) % 4 : k.correta;
  await rpc(`SELECT save_mock_answer($1, $2, $3)`, [exam, it.question_id, ans]);
}
const res = await rpc(`SELECT finish_mock_exam($1)`, [exam]);
check(Number(res.score) === 85, `nota ponderada: 15×1 + 40×1,75 = 85 (veio ${res.score})`);
check(res.approved === false, 'reprovado por zerar Conhecimentos Básicos (regra do edital)');
check(res.items.length === 70 && res.items.every((i) => i.correct_index !== undefined), 'resultado traz gabarito + explicação só depois de finalizar');
const res2 = await rpc(`SELECT finish_mock_exam($1)`, [exam]);
check(res2.score === res.score, 'finalizar de novo é idempotente');
check((await rpc(`SELECT save_mock_answer($1, $2, 1)`, [exam, items[0].question_id])).error === 'finished', 'não aceita resposta depois de finalizar');
const attempts = (await one(`SELECT count(*)::int n FROM user_question_attempts WHERE user_id=$1`, [free])).n;
check(attempts === 70, `respostas alimentam o progresso da trilha (${attempts} tentativas)`);

const quota = await rpc(`SELECT start_mock_exam($1, $2)`, [medio.id, cargo]);
check(quota.error === 'free_quota', 'Free: segundo simulado no mês é bloqueado');

// ---------- D. Passe Concurso ----------
await as(null, 'authenticated');
check((await rpc(`SELECT grant_exam_pass($1, $2, 'cs_test_1', 4990)`, [plus, medio.track_id])).error === 'forbidden', 'grant_exam_pass recusa chamada de cliente');
await as(null, 'service_role');
const pass = await rpc(`SELECT grant_exam_pass($1, $2, 'cs_test_1', 4990)`, [plus, medio.track_id]);
check(pass.success === true, `Passe Concurso concede Plus até ${pass.expires_at}`);
check((await rpc(`SELECT grant_exam_pass($1, $2, 'cs_test_1', 4990)`, [plus, medio.track_id])).duplicate === true, 'webhook repetido não duplica (idempotente)');
check((await one(`SELECT tier FROM profiles WHERE user_id=$1`, [plus])).tier === 'plus', 'perfil vira Plus (profiles.tier)');
await as(plus);
const access = await rpc(`SELECT get_premium_access()`);
check(access.source === 'grant' && access.grant_kind === 'exam_pass' && !!access.access_until, 'get_premium_access identifica o Passe Concurso');
await as(null, 'service_role');
await as(plus);
const p1 = await rpc(`SELECT start_mock_exam($1, $2)`, [medio.id, cargo]);
await rpc(`SELECT finish_mock_exam($1)`, [p1.exam_id]);
const p2 = await rpc(`SELECT start_mock_exam($1, $2)`, [medio.id, cargo]);
check(!!p2.exam_id && !p2.error, 'Plus: simulados ilimitados');
const overlap = (await one(`SELECT count(*)::int n FROM mock_exam_items a JOIN mock_exam_items b ON a.question_id=b.question_id WHERE a.exam_id=$1 AND b.exam_id=$2`, [p1.exam_id, p2.exam_id])).n;
console.log(`INFO  questões repetidas entre o 1º e o 2º simulado do mesmo aluno: ${overlap}/70 (segundo prioriza erradas; sem resposta = errada)`);
await rpc(`SELECT finish_mock_exam($1)`, [p2.exam_id]);

// Gabarito não vaza por validate_answer enquanto o simulado está aberto.
const p3 = await rpc(`SELECT start_mock_exam($1, $2)`, [medio.id, cargo]);
const p3q = (await db.query(`SELECT question_id FROM get_mock_exam($1) LIMIT 1`, [p3.exam_id])).rows[0].question_id;
const attemptsBefore = (await one(`SELECT count(*)::int n FROM user_question_attempts WHERE user_id=$1 AND question_id=$2`, [plus, p3q])).n;
const leak = await rpc(`SELECT validate_answer($1, 0)`, [p3q]);
check(leak.error && leak.correct_index === undefined && leak.explicacao === undefined,
  `validate_answer recusa questão do simulado aberto (${leak.error})`);
check((await one(`SELECT count(*)::int n FROM user_question_attempts WHERE user_id=$1 AND question_id=$2`, [plus, p3q])).n === attemptsBefore,
  'a consulta recusada não vira tentativa');
await rpc(`SELECT finish_mock_exam($1)`, [p3.exam_id]);
check((await rpc(`SELECT validate_answer($1, 0)`, [p3q])).correct_index !== undefined, 'depois de finalizar, validate_answer volta a corrigir');

// Salvar e finalizar usam o mesmo lock. O PGlite tem uma conexão só, então a corrida em si
// não é reproduzível aqui: verificamos que a trava existe nas duas funções.
const saveSrc = await fnSrc(db, 'save_mock_answer');
const finishSrc = await fnSrc(db, 'finish_mock_exam');
check(/FROM public\.mock_exams[^;]*FOR UPDATE/.test(saveSrc) && /FROM public\.mock_exams[\s\S]*?FOR UPDATE/.test(finishSrc),
  'save_mock_answer e finish_mock_exam travam a mesma linha (FOR UPDATE) — corrida real só testável em Postgres com 2 conexões');

// ---------- C. Revisão espaçada ----------
await as(free);
const sched = await one(`SELECT count(*)::int n, min(due_on - _today_local())::int d FROM question_review_schedule WHERE user_id=$1`, [free]);
check(sched.n === 15 && sched.d === 1, `15 erros entram na fila para amanhã (n=${sched.n}, +${sched.d}d)`);
let q = await rpc(`SELECT get_review_queue(20)`);
check(q.due_total === 0, 'nada vence hoje');
await db.query(`UPDATE question_review_schedule SET due_on = _today_local() WHERE user_id=$1`, [free]);
q = await rpc(`SELECT get_review_queue(20)`);
check(q.due_total === 15 && q.question_ids.length === 5 && q.limited === true, 'Free vê 15 vencidas mas pratica 5 por dia');
const qid = q.question_ids[0];
const right = (await one(`SELECT correta FROM questions WHERE id=$1`, [qid])).correta;
await rpc(`SELECT validate_answer($1, $2)`, [qid, right]);
let row = await one(`SELECT box, (due_on - _today_local())::int d FROM question_review_schedule WHERE user_id=$1 AND question_id=$2`, [free, qid]);
check(row.box === 2 && row.d === 3, `acerto na revisão sobe para a caixa 2, volta em 3 dias (box=${row.box}, +${row.d}d)`);
await rpc(`SELECT validate_answer($1, $2)`, [qid, right]);
row = await one(`SELECT box FROM question_review_schedule WHERE user_id=$1 AND question_id=$2`, [free, qid]);
check(row.box === 2, 'acertar de novo antes de vencer não promove');
// Compressão perto da prova: prova daqui a 4 dias -> caixa 3 (7d) vira 2d.
await db.query(`UPDATE study_tracks SET exam_date = _today_local() + 4 WHERE id=$1`, [medio.track_id]);
await db.query(`UPDATE question_review_schedule SET due_on=_today_local() WHERE user_id=$1 AND question_id=$2`, [free, qid]);
await rpc(`SELECT validate_answer($1, $2)`, [qid, right]);
row = await one(`SELECT box, (due_on - _today_local())::int d FROM question_review_schedule WHERE user_id=$1 AND question_id=$2`, [free, qid]);
check(row.box === 3 && row.d === 2, `perto da prova o intervalo encolhe: caixa 3 em ${row.d}d (seria 7d)`);
await db.query(`UPDATE study_tracks SET exam_date = $2 WHERE id=$1`, [medio.track_id, medio.exam_date]);
await rpc(`SELECT validate_answer($1, $2)`, [qid, (right + 1) % 4]);
row = await one(`SELECT box, lapses FROM question_review_schedule WHERE user_id=$1 AND question_id=$2`, [free, qid]);
check(row.box === 1 && row.lapses === 2, 'errar de novo volta para a caixa 1 e conta o lapso');

// O limite Free é por DIA: até aqui o aluno respondeu 2 revisões vencidas.
q = await rpc(`SELECT get_review_queue(20)`);
check(q.done_today === 2 && q.question_ids.length === 3 && q.free_remaining_today === 3,
  `Free: depois de 2 revisões, restam 3 hoje (veio ${q.question_ids.length})`);
for (const id of q.question_ids) {
  const c = (await one(`SELECT correta FROM questions WHERE id=$1`, [id])).correta;
  await rpc(`SELECT validate_answer($1, $2)`, [id, c]);
}
q = await rpc(`SELECT get_review_queue(20)`);
check(q.question_ids.length === 0 && q.free_remaining_today === 0 && q.due_total > 0,
  `Free: pedir de novo no mesmo dia não traz mais (vencidas ainda: ${q.due_total})`);
await as(plus);
const qp = await rpc(`SELECT get_review_queue(20)`);
check(qp.limited === false && qp.free_remaining_today === null, 'Plus: fila sem limite diário');
await as(free);

// ---------- B. Posição entre candidatos ----------
await as(free);
const stAlone = await rpc(`SELECT get_mock_exam_standing($1)`, [exam]);
check(stAlone.enough_data === true && stAlone.partial === true && stAlone.candidates < 20 && typeof stAlone.above_median === "boolean"
  && stAlone.position === undefined, 'com poucos candidatos já mostra o ranking, marcado como parcial (Free sem posição)');
await as(null, 'service_role');
// 25 candidatos com notas 30, 32,5 ... 90: dois acima de 85 -> o aluno fica em 3º.
for (let i = 0; i < 25; i++) {
  const u = await mkUser(`c${i}@test.local`);
  await db.query(`INSERT INTO mock_exams(user_id, module_id, cargo, deadline, finished_at, score, approved, total_questions)
                  VALUES ($1,$2,$3, now(), now(), $4, $5, 70)`, [u, medio.id, cargo, 30 + i * 2.5, 30 + i * 2.5 >= 40]);
}
await as(free);
const stFree = await rpc(`SELECT get_mock_exam_standing($1)`, [exam]);
check(stFree.enough_data && stFree.detail === false && stFree.above_median === true && stFree.position === undefined,
  'Free: só vê se está na metade de cima (sem posição)');
// O mesmo simulado visto como Plus: o aluno ganha um Passe e passa a ver a posição.
await as(null, 'service_role');
await rpc(`SELECT grant_exam_pass($1, $2, 'cs_test_free_upgrade', 4990)`, [free, medio.track_id]);
await as(free);
const st = await rpc(`SELECT get_mock_exam_standing($1)`, [exam]);
check(st.enough_data && st.partial === false && st.detail === true && st.candidates === 27 && st.position === 3,`Plus: posição entre candidatos ${st.position}º de ${st.candidates} (percentil ${st.percentile})`);

// ---------- Discursiva: cota semanal ----------
const longText = 'A transparência na administração pública municipal exige publicidade ativa dos atos. '.repeat(5);
await as(null, 'authenticated');
let forbidden = false;
try { await rpc(`SELECT begin_essay_submission($1,$2,$3,'Tema de teste da discursiva',$4,25)`, [plus, medio.id, cargo, longText]); }
catch { forbidden = true; }
check(forbidden, 'begin_essay_submission recusa chamada de cliente');
await as(null, 'service_role');
const ids = [];
for (let i = 0; i < 4; i++) ids.push(await rpc(`SELECT begin_essay_submission($1,$2,$3,'Tema de teste da discursiva',$4,25)`, [plus, medio.id, cargo, longText]));
check(ids.slice(0, 3).every(Boolean) && ids[3] === null, 'discursiva: 3 por semana, a 4ª é recusada');
await db.query(`UPDATE essay_submissions SET status='error' WHERE id=$1`, [ids[0]]);
check(!!(await rpc(`SELECT begin_essay_submission($1,$2,$3,'Tema de teste da discursiva',$4,25)`, [plus, medio.id, cargo, longText])),
  'correção que deu erro devolve a vaga');
await as(plus);
const eq = await rpc(`SELECT get_essay_quota()`);
check(eq.plus === true && eq.used === 3 && eq.remaining === 0 && !!eq.next_slot_at, `get_essay_quota: ${eq.used}/${eq.limit}, próxima vaga informada`);

// ---------- E. Geração das específicas ----------
const wt = (await db.query(`SELECT area, cargo IS NOT NULL AS por_cargo, min(weekly_target)::int mn, max(weekly_target)::int mx
  FROM study_track_subjects GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
const espec = wt.find((r) => r.area === 'Conhecimentos Específicos' && r.por_cargo);
const others = wt.filter((r) => !(r.area === 'Conhecimentos Específicos' && r.por_cargo));
// D18 (20261130130000): específicas de cargo de 42 para 21 por semana (3/dia).
check(espec?.mn === 21 && espec?.mx === 21,
  `meta semanal: específicas de cargo = 21 (3/dia; demais: ${others.map((r) => r.mx).join(', ')})`);

// ---------- Profundidade do banco (quantos simulados distintos cabem) ----------
console.log('\nProfundidade do banco de Específicas (40 por simulado):');
const depth = (await db.query(`
  SELECT m.slug, ts.cargo, count(q.id)::int n
  FROM study_track_subjects ts JOIN study_track_modules m ON m.id=ts.module_id
  JOIN questions q ON q.subject_id=ts.subject_id AND q.is_active AND (q.nivel IS NULL OR q.nivel=m.nivel)
  WHERE ts.area='Conhecimentos Específicos' GROUP BY 1,2 ORDER BY 3`)).rows;
for (const d of depth) console.log(`  ${d.slug.padEnd(15)} ${String(d.cargo ?? '(comum)').padEnd(45)} ${String(d.n).padStart(3)} questões = ${(d.n / 40).toFixed(1)} simulados inéditos`);

// ---------- Consultas de validação de negócio rodam no schema atual ----------
await as(null, 'service_role');
const metricSql = fs.readFileSync(path.join(here, 'sql/metricas_validacao.sql'), 'utf8')
  .split(/\n(?=-- H\d)/).filter((s) => /^-- H\d/.test(s));
for (const block of metricSql) {
  const name = block.match(/^-- (H\d)/)[1];
  try { await db.exec(block); check(true, `consulta ${name} executa`); }
  catch (e) { check(false, `consulta ${name}: ${e.message}`); }
}

// H5 confere com uma contagem independente (cada par aluno+questão cuja última resposta foi errada).
const h5 = (await db.query(metricSql.find((b) => b.startsWith('-- H5')))).rows[0];
const truth = await one(`
  SELECT count(*)::int AS questoes, count(DISTINCT user_id)::int AS alunos FROM (
    SELECT user_id, is_correct, row_number() OVER (PARTITION BY user_id, question_id ORDER BY created_at DESC, id DESC) rn
    FROM user_question_attempts) x
  WHERE rn = 1 AND NOT is_correct`);
check(Number(h5.questoes_para_revisar) === truth.questoes && Number(h5.alunos) === truth.alunos && truth.questoes > truth.alunos,
  `H5 soma questões, não alunos (${h5.questoes_para_revisar} questões de ${h5.alunos} alunos)`);

// ---------- Teto diário do Free no servidor (D19) ----------
await as(null, 'service_role');
const capUser = await mkUser('cap-free@test.local');
const capQs = (await db.query(`SELECT id, correta FROM questions WHERE is_active AND NOT is_premium LIMIT 36`)).rows;
await as(capUser);
let capOk = 0;
for (const q of capQs.slice(0, 35)) {
  const r = await rpc(`SELECT validate_answer($1, $2)`, [q.id, q.correta]);
  if (r.is_correct === true) capOk++;
}
const capBlocked = await rpc(`SELECT validate_answer($1, 0)`, [capQs[35].id]);
check(capOk === 35 && capBlocked.error === 'daily_limit', `Free: 35 respostas corrigidas no dia (30 + 5 revisões), a 36ª recusa (${capBlocked.error ?? 'passou'})`);
check((await one(`SELECT count(*)::int n FROM user_question_attempts WHERE user_id = $1`, [capUser])).n === 35,
  'Free: resposta recusada pelo teto não vira tentativa');
await as(null, 'service_role');
await rpc(`SELECT grant_exam_pass($1, $2, 'cs_test_cap_upgrade', 4990)`, [capUser, medio.track_id]);
await as(capUser);
check((await rpc(`SELECT validate_answer($1, 0)`, [capQs[35].id])).error === undefined, 'Plus: sem teto diário');

// Simulado finalizado hoje: as tentativas que ele grava (created_at = finished_at, mesma
// transação) não contam; praticar depois as mesmas questões conta (revisão do Codex no PR #43).
await as(null, 'service_role');
const simUser = await mkUser('cap-sim@test.local');
await db.exec('BEGIN');
const simExam = (await one(`INSERT INTO mock_exams(user_id, module_id, cargo, deadline, finished_at, score, approved, total_questions)
  VALUES ($1,$2,$3, now(), now(), 50, true, 36) RETURNING id`, [simUser, medio.id, cargo])).id;
for (const [i, q] of capQs.entries()) {
  await db.query(`INSERT INTO mock_exam_items(exam_id, question_id, position, area, points) VALUES ($1,$2,$3,'Geral',1)`, [simExam, q.id, i + 1]);
  await db.query(`INSERT INTO user_question_attempts(user_id, question_id, selected_index, is_correct) VALUES ($1,$2,$3,true)`, [simUser, q.id, q.correta]);
}
await db.exec('COMMIT');
await as(simUser);
let simOk = 0;
for (const q of capQs.slice(0, 35)) if ((await rpc(`SELECT validate_answer($1, $2)`, [q.id, q.correta])).is_correct === true) simOk++;
const simBlocked = await rpc(`SELECT validate_answer($1, 0)`, [capQs[35].id]);
check(simOk === 35 && simBlocked.error === 'daily_limit',
  `Free: as 36 do simulado não contam, mas praticar as mesmas questões conta (${simOk} corrigidas, a 36ª: ${simBlocked.error ?? 'passou'})`);

console.log(failures ? `\n${failures} FALHA(S)` : '\nTodos os testes passaram');
process.exit(failures ? 1 : 0);
