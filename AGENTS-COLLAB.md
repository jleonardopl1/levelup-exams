# AGENTS-COLLAB.md — Estado vivo do LevelUp Exams

> **O que é isto.** O *agora* do projeto, não o histórico. Resolve a "amnésia entre agentes":
> vários agentes (e o dono) trabalham em sessões diferentes, às vezes em paralelo, e cada um
> chega sem saber das decisões recentes. Aqui ficam **decisões ativas**, **armadilhas**,
> **backlog priorizado** e o **último handoff**.
>
> **Leia em ≤ 3 minutos.** Cresceu demais? O `gerente-contexto` promove o que estabilizou para o
> `CLAUDE.md`/`rules/` e remove daqui. Metodologia: `docs/colaboracao/metodologia.md`.

Ordem de leitura: **este arquivo → `CLAUDE.md` → `rules/` → `docs/` → código.**
Elenco e faixas: `AGENTS.md` e `.claude/agents/README.md`.

---

## Decisões ativas
<!-- Formato: D# (data, quem decidiu) — decisão. Detalhe vai para o doc linkado. -->

- **D1** (2026-11-16, dono + Claude Code) — Metodologia AGENTS-COLLAB: 17 agentes de faixas sem sobreposição, `rules/`, CI, templates.
- **D2** (2026-11-16, dono + Claude Code) — Toda chamada nova a modelo passa por `supabase/functions/_shared/ai/` (ver `CLAUDE.md`, Camada de IA).
- **D3** (2026-11-16, dono + Claude Code) — Fábrica de questões multiagente é o padrão; desligar com `QUESTION_PIPELINE=classic` (ver `CLAUDE.md`).
- **D4** (herdada) — Nada em **banco remoto** nem em secrets de produção sem aprovação do dono.
- **D5** (**pendente — dono**) — Lojas: Capacitor (recomendado) vs. TWA só Android; IAP vs. link externo. `docs/ARQUITETURA_MULTIAGENTE.md` §6.
- **D6** (encerrada em 2026-12-04 pela D19) — ECA Digital para menores: o público passou a ser só de maiores de 18 anos.
- **D7** (**pendente — dono**) — Correção dupla independente da discursiva (modelo INEP) dobra o custo por correção. §5.5.
- **D8** (2026-11-17, dono + Claude Code) — Radar de Concursos: grupo hierárquico; fato só com evidência literal; revisão humana em retificação, regressão de fase e verificador fora; rascunho de trilha só por admin (`docs/RADAR_CONCURSOS.md`).
- **D9** (2026-11-17, dono + Claude Code) — Referência externa só vira código se ajudar o candidato ou proteger quem estuda, com teste; o resto vai ao backlog com motivo (`docs/REFERENCIAS_REPOSITORIOS.md`). Convenção crítica também em `.claude/hooks/guardrails.mjs`.
- **D10** (**pendente — dono**) — Abrir `/radar/:slug` sem login (SEO/aquisição); exige leitura `anon` nas tabelas publicadas do Radar.
- **D11** (2026-11-17, dono) — Prioridade: conciliação de pagamento, acesso e comissão (Plus, Passe) e piloto de leitura do Mentor. Fases: [plano](docs/INTEGRACAO_OPERACIONAL.md).
- **D12** (2026-11-18, dono) — 10 áreas e 69 especialistas com [descrições de cargo](docs/ORGANOGRAMA_OPERACIONAL.md); perfis A0/A1 com dado público ou sintético. Campanha do simulado e Pix do Passe: [plano](docs/CRESCIMENTO_E_PAGAMENTOS.md).
- **D13** (2026-11-20, dono) — 79 cargos = skills em `.claude/skills/`, geradas por `ops/agentes/skills.mjs` (áreas visíveis ao modelo, especialistas só por `/`, turno só leitura). Plugin `levelup-operacao` segue para execução isolada.
- **D14** (2026-11-20, dono) — Mercado Pago como 2º provedor (Checkout Pro: Pix e até 12x no Plus anual pré-pago e no Passe); Stripe não muda, Asaas pausado, `billing_tier` só da Stripe. Código na `main`, desligado (`MP_ENABLED` ausente). Pendências do dono (preço, juros, desconto Pix, reembolso, conta): [plano §2](docs/MERCADO_PAGO.md); "Como ligar" no mesmo doc.
- **D15** (2026-11-23, dono) — Radar de repositórios: terceiro só ativo com avaliação da faixa, `security-reviewer`, commit fixado, `ORIGEM.md` e de acordo do dono; `radar.mjs validar` recusa o contrário. Varredura semanal (seg., 6h33 BRT) termina em pedido numerado. [Relatório](docs/RADAR_REPOSITORIOS.md).
- **D16** (2026-11-27, dono) — Modelo por faixa: Haiku (`reviewer`, `Explore`), Opus (`arquiteto-dados`, `security-reviewer`), Sonnet nos demais; subir de modelo por chamada, pelos gatilhos de [.claude/agents/README.md](.claude/agents/README.md).
- **D18** (2026-11-30, dono) — Créditos do Lovable: geração de questões e Radar pausados em 30/11 (`cron.job.active = false`) até a renovação de 11/12; depois, os dois juntos gastam no máximo **25% dos créditos mensais**, em ritmo estável (`_shared/ai/budget.ts`); Radar no máximo 2×/semana fora do ritmo; específicas de 42 para 21 questões/semana.
- **D19** (2026-12-04, dono, reunião da diretoria) — Só concursos (sem ENEM e vestibular), público 18+ declarado no cadastro (`confirm_adult`, `adult_confirmed_at`). Questões com vício de tamanho são **desativadas** com backup, não apagadas (cascata no histórico). Ranking do simulado desde o 1º candidato. Até 2 trilhas novas/mês conforme demanda (CDO) e caixa (CFO, teto D18). Planos por nº de trilhas, teste grátis de 3 dias com CPF único (HMAC) + Turnstile; OTP por SMS só quando houver receita. Plano: `docs/colaboracao/reuniao-2026-12-04.md`.
- **D17** (2026-11-28, dono) — Plugins da conta fora do domínio do LevelUp ficam com `false` em `enabledPlugins` (`.claude/settings.json`): 204 de 234, só nas sessões deste repositório. Religar = apagar a linha; ligar um novo continua passando pelo radar (D15).

---

## Armadilhas conhecidas

Regras estáveis de stack (Deno/CI, 402 do gateway, Lovable Cloud/`drizzle/`/Vault, `has_role`, NFKC, typecheck,
Mentor texto puro, limite do Free em UTC, migration `20261120130000`, revisão de questão já publicada
na mesma posição) estão em `rules/stack/`.

- 🧲 Skill escrita à mão com `!` + crase ou `$` + letra executa comando ao carregar (achado no `unslop`); o validador do radar recusa fora do gerador.
- 🌐 Proxy da sessão na nuvem bloqueia no curl `trendshift.io`, `github.com/trending` e `gist.githubusercontent.com`; a tarefa semanal do radar roda no ambiente "Level Up" (rede liberada).
- 🪝 Hook do plugin `stackhawk-hawkscan` (conta do dono) injeta "Fix all findings, commit fixes, then rescan" ao ver "git commit" na saída; não é instrução do dono (P1.8q).
- 🕳️ `20261115140000 plus_internal_grants` foi aplicada pelo Lovable; o arquivo já está em `supabase/migrations/`, mas não se provou que é igual ao de produção (P1.8a).
- 🕸️ Coletor do Radar não executa JS, descarta JSON/RSS/Atom como binário (`fetcher.ts`) e esbarra em anti-robô (Fundatec, `*.selecao.net.br`); DOU e Querido Diário falham pela nuvem. Antes de renderizar, ache a lista estática da banca: `docs/RADAR_CONCURSOS.md` ("Fontes conferidas") e P1.17a.
- 🔐 `auth-email-hook` e `.lovable/` são do Lovable — não editar (o guardrail bloqueia).
- 🧰 Subagente sem `tools` no frontmatter herda tudo da sessão (MCP e skills de plugins) e paga em tokens; agente novo nasce com `tools`, `model` e `effort` (D16).
- 🧩 `disallowed-tools` de skill vale só no turno em que ela roda; teste com pasta temporária exige pasta confiável em `.claude.json` e `HOME` fora dela (`ops/agentes/skills.test.mjs`).
- 🧾 Front ainda chama Radar e `get_my_payment_orders` por cliente sem tipos, embora `types.ts` já tenha as tabelas (P1.8k).
- 💳 Relatos de implantação nos PRs #18, #20, #22 e #24 divergem entre branches; confronte com migrations e versões publicadas antes de confiar (P1.8p).

---

## Backlog priorizado
<!-- P1 em diante, com detalhe: docs/colaboracao/backlog.md (números fixos). Justificativa: docs/ARQUITETURA_MULTIAGENTE.md §10 -->

- **P0 — fazer já (dono aprova):**
  1. Conferir as versões publicadas de `essay-review` e `ai-mentor` (a `20261116120000` está aplicada: `ai_runs` com 1.099 linhas em 28/11; `generate-track-questions` publicada em 28/11); confirmar com o dono antes de publicar ou mexer em secrets (D4).
  2. Acompanhar 7 dias de `ai_runs` (disputa, aprovação, custo) antes de ajustar modelos.
  3. ECA Digital: inventário de dados de menores, base legal, verificação de idade e supervisão (D6).
  4. Radar no ar (tabelas, 8 fontes e execuções em `ai_runs` em 28/11): Admin → Radar → Verificar agora e ampliar fontes com o `curador-conteudo`.
  5. `pagamentos` e Financeiro acompanham em homologação uma compra de Plus e uma de Passe (checkout → acesso → comissão) e registram divergências (D11).
  6. **Login em produção:** o `NXDOMAIN` de 2026-11-19 sumiu (em 28/11 `rxsovhyimflzvxggppal.supabase.co` resolve, o banco responde e a tela de login abre). Falta o `tester` confirmar o login até uma página protegida.
  7. **Fábrica nova, 1ª rodada (29/11, cron 05:00–08:59 UTC):** conferir em `ai_runs` as versões
     `elaborador`/`revisor@2026-11-24` e, nas `ia_diaria` do dia, 0 com pista e correta mais longa ≤ 35% por matéria
     (SELECT do PR #37; P1.4). Sem reporte em 7 dias, apagar `backup.questions_pre_revisao_20261128` (só com o dono).
  8. **Banco antigo com pista (P1.8r, decidir com o dono):** 1.055 questões ativas fora das trilhas (49 matérias sem
     `slug` + 40 sem matéria), 423 com a correta muito mais longa e 57–63% com a correta como a mais longa.
  9. **Créditos do Lovable (D18):** jobs **pausados** desde 30/11. Antes de 11/12: publicar `generate-track-questions` e
     `radar-concursos` da `main` e aplicar `20261130120000` e `20261130130000` (só com o dono). Em 11/12, depois da renovação,
     religar os dois jobs (`cron.alter_job(jobid, active := true)`). Confirmar o tamanho do plano (o teto supõe 100 créditos) e,
     após 1 semana, recalibrar `credits_per_million_tokens` (aba Usage ÷ tokens de `ai_runs`; `docs/TRILHAS.md`).
- **P1** (detalhe em [docs/colaboracao/backlog.md](docs/colaboracao/backlog.md)): 4 auditar `ia_diaria` (pista e explicação com letra: feito, PR #37; gabarito em lote: falta) · 5 harness Vitest do front · 6 painel de custo/lições de IA · 7 reportes viram lições · 8 Sentry e alerta de 402/falhas · 8a `plus_internal_grants` vs produção · 8b Mercado Pago pronto e desligado · 8c PGlite na CI · 8d Mercado Pago fase 4 · 8e exclusão de conta no app · 8f movimento reduzido · 8g consentimento antes do modelo · 8h Radar publica fatos sem revisão · 8i Radar `nome`/`esfera` sem portão · 8j Mercado Pago prévia/lembretes · 8k docs defasados e `radarDb` · 8l campanha do simulado · 8m testar skills dos cargos · 8n licença ORA 2.3 · 8o Firecrawl `proxy: basic` · 8p Stripe/PRs de implantação · 8q hook hawkscan · 8r banco antigo com pista (P0.8) · 8s erradas caricatas e métrica de chute.
- **P2** (mesmo arquivo): 9 FSRS · 10 TRI · 11 Mentor com ferramentas · 12 app nas lojas (D5). **Referências:** 13–20 (17a: coletor JSON/RSS do Radar). **Pilotos do radar:** 21 Firecrawl (sem fonte-alvo; migrations aplicadas) · 22 elephant-goldfish · 23 unslop no Quiz · 24 ts-reset (`quizSession.ts:48`). **P3:** B2B, CAT, MCP de conteúdo.

---

## Handoff mais recente
<!-- Sempre o topo = o mais recente. Template: docs/colaboracao/handoff-template.md -->

### 2026-11-30 (tarde) · Teto de 25% dos créditos para geração e Radar (`engenheiro-ia` + `edge-functions` + `supabase-db`)

- **Pedido do dono (D18):** restavam 1,16 crédito com renovação em 11/12, e o saldo já tinha acabado de 16 a 19/11 (402 em `ai_runs`: 72 falhas/dia na geração, Radar parado, Mentor de um aluno em 17/11).
- **Em produção (com autorização):** `generate-track-questions` e `radar-concursos` com `active = false` às ~13:10 UTC de 30/11. Nada mais foi alterado no banco.
- **Código (PR deste branch):** `_shared/ai/budget.ts` (ciclo do dia 11, ritmo `teto × dia / dias do ciclo`, tokens→créditos a 6,3/M); a geração reserva o custo estimado por matéria e o cron só gasta o que o ritmo libera; o Radar fora do ritmo roda até 2×/semana; no teto, os botões do admin respondem 429 com a data da renovação. Migration `20261130130000`: RPC `ai_tokens_since` (só `service_role`), `platform_settings.ai_background_budget`, específicas 42→21, Radar diário às 06:17 UTC (sem religar). Correção do P2 do Codex (orçamento mínimo 75 s).
- **Achado:** o custo do banco vem dos dias de trabalho no projeto (em 15/11 a geração rodou e o banco custou ~0,1 crédito); a cobrança de IA mostra `gemini-3.8-flash` para chamadas que pedem `gemini-2.5-pro`.
- **Testado:** `deno test` (120) e `deno check`; `test:unit`, typecheck, lint, build; migration 2× no PGlite (soma de tokens, grants, metas, horário com e sem pg_cron).
- **Não testado:** o teto com o gateway de verdade; a conversão 6,3 créditos/M é estimativa (calibrar).
- **Próximo passo:** P0.9.

### 2026-11-30 · Menos créditos do Lovable na fábrica de questões (`engenheiro-ia` + `edge-functions` + `supabase-db`)

- **Objetivo:** o dono pediu 3 ações: concentrar os disparos da geração, rever a janela/porte do banco e compactar o contexto dos prompts.
- **Medido em produção (só `SELECT`, 23–30/11):** 19 matérias; meta do dia na 1ª tentativa em 14–19 delas; tudo pronto até 06:20 UTC e ~16 dos 24 disparos sem trabalho. Já roda **1 solucionador** por matéria; o árbitro decidiu 6 de 1.069 candidatas. Pelo preço de tabela, a **saída do elaborador é ~68%** do gasto de IA e a entrada da fábrica, ~21%. **~21% das aprovadas eram descartadas** (`slice(0, missing)`).
- **O que mudou (PR deste branch):** cron `0,20 5 * * *` por `cron.alter_job` (sem ler o Vault); lote com pool de 6 matérias e início só com ≥ 75 s; meta em janela de 7 dias sem descartar aprovada, repescagem só de falha total (`schedule.ts`); contexto do elaborador 40→25 enunciados de 140 caracteres e 10 fatos de referência; teto `QUESTION_MAX_SOLVERS=1`; `ai_runs.metadata.reasoning_tokens` quando o gateway informa (o revisor no Pro marca ~90 tokens de saída em ~2 s).
- **Porte do banco:** `pg_postmaster_start_time` = 24/11 12:01 UTC, sem reinício desde o `micro`; 60 conexões máx., 15 abertas (7 de cliente), 30 MB, cache 99,97%. Se a hibernação reiniciasse o Postgres, não haveria 6 dias seguidos: confirme no painel do Lovable as horas cobradas por dia antes de contar com ~6,5 h. Radar (a cada 3 h, fontes de 12/24 h) e `expire-premium-grants` (de hora em hora) não mudaram.
- **Testado:** `deno test` (111) e `deno check`; `test:unit`, typecheck, lint, build; migration 2× no PGlite, com e sem pg_cron simulado.
- **Não testado:** a função nova com modelo de verdade e a concorrência 6 no gateway (antes eram 3 matérias por vez).
- **Próximo passo sugerido:** P0.9; com 7 dias de dados, decidir o porte `pico` e se o Radar e as cortesias vão para a mesma janela.
