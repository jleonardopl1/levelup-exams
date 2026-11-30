# Trilhas de estudo por concurso

A primeira trilha é a do **Concurso da Câmara Municipal de Cuiabá-MT (Edital nº 001/2026-CMC, Instituto Selecon)**, com prova objetiva e discursiva em **20/12/2026**.

## O que o aluno encontra (`/trilhas/camara-cuiaba-2026`)

- **Módulos Nível Médio e Nível Superior**, com seletor de cargo (Técnico Legislativo, Sonorização, Cerimonial, Analista Legislativo e especialidades, Contador e Controlador Interno). Cada cargo vê as matérias comuns e a específica dele.
- **Quadro da prova do edital** por área (Básicos, Gerais e Específicos), com quantidade de questões, peso (1 ou 1,75) e a regra de não zerar nenhuma área.
- **Projeção de nota** (0–100): aplica o acerto atual do aluno em cada área ao peso que ela tem no edital e compara com o mínimo de 40 pontos.
- **Foco de hoje**: as 3 matérias com maior retorno esperado (peso no edital × erros × pouca cobertura).
- Por matéria: **Praticar** (inéditas primeiro, depois as que errou), **Revisar erros** (só as questões cuja última resposta foi errada) e **Novas da semana**, além do conteúdo programático do edital e de como a banca cobra o tema.
- Regras de aprovação, discursiva, títulos, desempate e cronograma.

## Banco de questões

| Matéria | Questões |
|---|---|
| Língua Portuguesa | 54 |
| Raciocínio Lógico e Matemático | 67 (51 no médio; 16 de tabela-verdade, análise combinatória e probabilidade só no superior) |
| Noções de Informática | 61 |
| Legislação (LOM, Regimento Interno, LC 93/2003, LC 235/2011 com a LC 609/2026) | 98 |
| História e Geografia de Mato Grosso | 59 |
| Noções de Ética e Filosofia | 52 |
| Relações Interpessoais | 51 |
| Noções de Administração Pública (superior) | 51 |
| Técnico Legislativo — específica | 58 |
| Técnico Legislativo — Sonorização | 56 |
| Técnico Legislativo — Cerimonial | 53 |
| Analista Legislativo — específica | 54 |
| Analista — Tecnologia da Informação | 63 |
| Analista — Segurança do Trabalho | 53 |
| Analista — Psicólogo | 52 |
| Analista — Assistente Social | 51 |
| Analista — Jornalismo | 52 |
| Contador | 54 |
| Controlador Interno | 52 |
| **Total** | **1.091** |

Sobre a origem: as questões são **autorais, no padrão da Selecon** (4 alternativas, uma correta), escritas a partir do Anexo V do edital e dos temas que mais caem em provas anteriores, com explicação e fundamento legal. Não são cópias literais de provas anteriores. As questões de **legislação municipal** foram escritas a partir do texto compilado das normas (LOM, Regimento Interno, LC 93/2003 e LC 235/2011, atualizado até outubro/2026), e cada explicação cita o artigo.

O conteúdo fica versionado em `content/trilhas/camara-cuiaba-2026/` (um JSON por matéria). Para alterar ou acrescentar questões:

```bash
node scripts/build-track-seed.mjs camara-cuiaba-2026
```

O script valida tudo (4 alternativas distintas, gabarito, explicação, mínimo de 50 por matéria e por nível), embaralha as alternativas de forma determinística para equilibrar o gabarito e regera a migration `supabase/migrations/20261110130100_trilha_camara_cuiaba_2026.sql`. A migration é idempotente: pode ser reaplicada sem duplicar nada (`content_hash`).

### Lotes diários revisados

Além da geração automática, lotes de questões autorais revisadas entram em `content/trilhas/<slug>/diarias/AAAA-MM-DD.json` (formato compacto, com o campo `s` indicando a matéria). Ao rodar o script, cada lote vira sua própria migration (`AAAAMMDD120000_<slug>_diarias_AAAAMMDD.sql`), validada contra todo o banco para não repetir questões. A distribuição segue o peso da matéria no edital.

## Questões novas toda semana

A Edge Function `generate-track-questions` publica **em média 3 questões novas por matéria por dia** (21 por semana, acima do mínimo de 15; desde 30/11/2026 as específicas também ficam em 21, antes eram 42) com uma **fábrica multiagente** (detalhes em `docs/ARQUITETURA_MULTIAGENTE.md` §5.3). Para cada matéria ela:

1. monta o contexto: conteúdo do edital por nível, tópicos menos explorados, últimos enunciados (para não repetir), uma base de fatos já verificados e as **lições** da matéria (erros já reprovados antes);
2. o **Elaborador** gera as questões no padrão da banca;
3. um **portão determinístico** barra falhas clássicas (pista de tamanho — a correta não pode se destacar por ser a mais longa, nem ser a mais longa em mais de 35% das questões da matéria —, "todas/nenhuma", gabarito copiado no enunciado; régua em `rules/stack/content-questions.md`);
4. em paralelo, o **Solucionador cego** resolve sem ver o gabarito e o **Revisor técnico** reprova gabarito duvidoso, mais de uma resposta defensável ou dado inventado;
5. se eles divergirem, o **Árbitro** decide (só mantém se confirmar o mesmo gabarito);
6. valida, embaralha (sem embaralhar quando a explicação cita letras; numéricas em ordem crescente, como a Selecon), deduplica e grava com `origem = 'ia_diaria'`; as reprovações viram lições (`ai_lessons`) e cada chamada é medida em `ai_runs`.

Na **Legislação municipal** (`ai_grounded_only = true`), a geração só pode usar os fatos já verificados das explicações autorais, o que impede artigos ou prazos inventados.

O agendamento (`pg_cron` + `pg_net`) dispara **duas vezes por dia, em lote**: 01h00 e 01h20 em Cuiabá (05:00 e 05:20 UTC; migration `20261130120000`). Cada disparo processa todas as matérias pendentes, `QUESTION_SUBJECT_CONCURRENCY` (padrão 6) em paralelo, e só começa uma matéria se ainda houver tempo para o pipeline inteiro; o das 01h20 é a repescagem. A meta é medida numa **janela de 7 dias** (`schedule.ts`): questão aprovada além da meta do dia fica no banco e abate os dias seguintes; dia abaixo da meta é compensado depois (até 2 a mais por dia); rodada parcial não se repete no mesmo dia, e só a matéria que não publicou nada ganha nova tentativa (até `QUESTION_MAX_ATTEMPTS_PER_DAY`, padrão 2). O administrador acompanha e dispara manualmente em **Admin → Questões → Questões novas das trilhas** (o disparo manual ignora o teto de tentativas).

**Teto de créditos (decisão do dono, 30/11/2026):** a geração e o Radar juntos gastam no máximo **25% dos créditos mensais do Lovable**, em ritmo estável (`supabase/functions/_shared/ai/budget.ts`). O ciclo vai do dia da renovação (11) ao mesmo dia do mês seguinte; até o fim do dia N, o gasto pode chegar a `teto × N / dias do ciclo`. Acima do ritmo o cron espera o dia seguinte; no teto do ciclo, nada roda até a renovação (o Mentor e a discursiva dos alunos ficam fora desse teto). Cada matéria reserva o custo estimado antes de começar. Sem medir o gasto (RPC `ai_tokens_since` ausente), nada é gerado. O teto fica em `platform_settings`, chave `ai_background_budget`, e muda sem publicar função:
```sql
-- 25% de um plano de 100 créditos; conversão calibrada pela aba Usage; renovação no dia 11. 0 desliga os jobs.
update platform_settings set value = '{"monthly_credits": 25, "credits_per_million_tokens": 6.3, "billing_day": 11}'::jsonb
where key = 'ai_background_budget';
```
Recalibre `credits_per_million_tokens` uma vez por mês: créditos de IA da aba Usage do Lovable ÷ milhões de tokens de `ai_runs` no mesmo período (a primeira soma da query abaixo).

Custo estimado pelos tokens de `ai_runs` (23–30/11/2026) e pelo preço de tabela dos modelos Gemini: a saída do Elaborador é ~68% do gasto de IA da fábrica e do Radar juntos; toda a entrada da fábrica, ~21%; o Solucionador, ~4%; o Árbitro, 0,2% (decide 0,6% das candidatas). Para acompanhar depois de uma mudança:
```sql
-- tokens por papel e por dia (entrada, saída e raciocínio, quando o gateway informa)
select created_at::date as dia, agent, model, count(*) as chamadas, sum(input_tokens) as entrada,
       sum(output_tokens) as saida, sum((metadata->>'reasoning_tokens')::int) as raciocinio
from ai_runs where function_name = 'generate-track-questions' and created_at > now() - interval '8 days'
group by 1, 2, 3 order by 1, 2;
-- aproveitamento: geradas x publicadas e arbitragem
select created_at::date as dia, sum((metadata->>'generated')::int) as geradas, sum((metadata->>'inserted')::int) as publicadas,
       sum((metadata->>'disputed')::int) as disputas, sum((metadata->>'arbitrated')::int) as arbitradas
from ai_runs where agent = 'orquestrador' and created_at > now() - interval '8 days' group by 1 order by 1;
```

## Implantação (nesta ordem)

1. **Migrations**: `supabase db push` (aplica `20261110130000_study_tracks.sql`, a trilha, o agendamento e o segredo do agendador no Vault).
2. **Segredos das Edge Functions** (Dashboard → Edge Functions → Secrets):
   - `LOVABLE_API_KEY`: já usado pelo Mentor IA;
   - opcionais: `QUESTION_MODEL` (padrão `google/gemini-2.5-pro`), `QUESTION_REVIEW_MODEL`, `QUESTION_SOLVER_MODELS` (padrão `google/gemini-2.5-flash`; lista separada por vírgula), `QUESTION_ARBITER_MODEL`, `QUESTION_MAX_SOLVERS` (padrão 1: com mais de um modelo em `QUESTION_SOLVER_MODELS`, só o primeiro roda, a não ser que este teto suba), `QUESTION_MAX_ARBITRATIONS` (padrão 3), `QUESTION_PIPELINE` (`classic` desliga solucionador e árbitro), `QUESTIONS_PER_SUBJECT_DAY` (padrão 3), `QUESTION_SUBJECT_CONCURRENCY` (padrão 6), `QUESTION_MAX_ATTEMPTS_PER_DAY` (padrão 2);
   - `QUESTION_CRON_SECRET` **não é mais necessário**: a migration `20261110140000_question_cron_secret_vault.sql` gera o segredo dentro do Vault e a função o lê de lá (RPC `get_question_cron_secret`, só `service_role`). Se a variável existir, ela tem prioridade e precisa ser igual ao segredo `question_cron_secret` do Vault.
3. **Publicar a função**: `supabase functions deploy generate-track-questions`; no Lovable Cloud, peça ao agente do Lovable que publique a função com o código da `main` (código vindo do GitHub não é publicado sozinho).
4. **Vault** (SQL Editor, uma vez por projeto), para o agendador saber o endereço do projeto:
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   ```
   Se `pg_cron`/`pg_net` não estiverem habilitados no projeto, habilite-os em Database → Extensions e reaplique `20261110130200_schedule_question_generation.sql`.
5. **Publicar o frontend**.

Para testar logo após o deploy: Admin → Questões → **Gerar agora**.

## Segurança

- `user_question_attempts` só é gravada pelo servidor, dentro de `validate_answer` (o cliente só lê as próprias tentativas). O gabarito continua inacessível ao cliente antes da resposta.
- `get_practice_questions` e `get_track_progress` são `SECURITY INVOKER`: o paywall (RLS de `questions`) e a RLS das tentativas continuam valendo.
- Trilhas, módulos e matérias são somente leitura para clientes; o log de geração é visível só para administradores.
- A função de geração aceita apenas o segredo do cron (comparação em tempo constante) ou um administrador autenticado.

## Nova trilha (outro concurso)

Crie `content/trilhas/<slug>/track.json` e os JSON de questões no mesmo formato, defina `migration_file` e rode o script. A geração diária passa a cobrir as matérias da nova trilha automaticamente.
