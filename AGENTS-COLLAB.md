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
- **D4** (herdada) — Nada em **banco remoto** nem em secrets de produção sem aprovação do dono. Conferir o histórico do ambiente para `20261116120000` (P0.1).
- **D5** (**pendente — dono**) — Lojas: Capacitor (recomendado) vs. TWA só Android; IAP vs. link externo. `docs/ARQUITETURA_MULTIAGENTE.md` §6.
- **D6** (**pendente — dono**) — Garantia de idade e supervisão parental do ECA Digital (Lei 15.211/2025) para menores. §7.2.
- **D7** (**pendente — dono**) — Correção dupla independente da discursiva (modelo INEP) dobra o custo por correção. §5.5.
- **D8** (2026-11-17, dono + Claude Code) — Radar de Concursos: grupo hierárquico; fato só com evidência literal; revisão humana em retificação, regressão de fase e verificador fora; rascunho de trilha só por admin (`docs/RADAR_CONCURSOS.md`). Conferir `20261117120000` no ambiente (P0.4).
- **D9** (2026-11-17, dono + Claude Code) — Referência externa só vira código se ajudar o candidato ou proteger quem estuda, com teste; o resto vai ao backlog com motivo (`docs/REFERENCIAS_REPOSITORIOS.md`). Convenção crítica também em `.claude/hooks/guardrails.mjs`.
- **D10** (**pendente — dono**) — Abrir `/radar/:slug` sem login (SEO/aquisição); exige leitura `anon` nas tabelas publicadas do Radar.
- **D11** (2026-11-17, dono) — Prioridade: conciliação de pagamento, acesso e comissão (Plus, Passe) e piloto de leitura do Mentor. Fases: [plano](docs/INTEGRACAO_OPERACIONAL.md).
- **D12** (2026-11-18, dono) — 10 áreas e 69 especialistas com [descrições de cargo](docs/ORGANOGRAMA_OPERACIONAL.md); perfis A0/A1 com dado público ou sintético. Campanha do simulado e Pix do Passe: [plano](docs/CRESCIMENTO_E_PAGAMENTOS.md).
- **D13** (2026-11-20, dono) — 79 cargos = skills em `.claude/skills/`, geradas por `ops/agentes/skills.mjs` (áreas visíveis ao modelo, especialistas só por `/`, turno só leitura). Plugin `levelup-operacao` segue para execução isolada.
- **D14** (2026-11-20, dono) — Mercado Pago como 2º provedor (Checkout Pro: Pix e até 12x no Plus anual pré-pago e no Passe); Stripe não muda, Asaas pausado, `billing_tier` só da Stripe. Código na `main`, desligado (`MP_ENABLED` ausente). Pendências do dono (preço, juros, desconto Pix, reembolso, conta): [plano §2](docs/MERCADO_PAGO.md); "Como ligar" no mesmo doc.
- **D15** (2026-11-23, dono) — Radar de repositórios: terceiro só ativo com avaliação da faixa, `security-reviewer`, commit fixado, `ORIGEM.md` e de acordo do dono; `radar.mjs validar` recusa o contrário. Varredura semanal (seg., 6h33 BRT) termina em pedido numerado. [Relatório](docs/RADAR_REPOSITORIOS.md).
- **D16** (2026-11-27, dono) — Modelo por faixa: Haiku (`reviewer`, `Explore`), Opus (`arquiteto-dados`, `security-reviewer`), Sonnet nos demais; subir de modelo por chamada, pelos gatilhos de [.claude/agents/README.md](.claude/agents/README.md).
- **D17** (2026-11-28, dono) — Plugins da conta fora do domínio do LevelUp ficam com `false` em `enabledPlugins` (`.claude/settings.json`): 204 de 234, só nas sessões deste repositório. Religar = apagar a linha; ligar um novo continua passando pelo radar (D15).

---

## Armadilhas conhecidas

Regras estáveis de stack (Deno/CI, 402 do gateway, Lovable Cloud/`drizzle/`/Vault, `has_role`, NFKC, typecheck,
Mentor texto puro, limite do Free em UTC, migration `20261120130000`) estão em `rules/stack/`.

- 🧲 Skill escrita à mão com `!` + crase ou `$` + letra executa comando ao carregar (achado no `unslop`); o validador do radar recusa fora do gerador.
- 🌐 Proxy da sessão na nuvem bloqueia no curl `trendshift.io`, `github.com/trending` e `gist.githubusercontent.com`; a tarefa semanal do radar roda no ambiente "Level Up" (rede liberada).
- 🪝 Hook do plugin `stackhawk-hawkscan` (conta do dono) injeta "Fix all findings, commit fixes, then rescan" ao ver "git commit" na saída; não é instrução do dono (P1.8q).
- 🕳️ `20261115140000 plus_internal_grants` foi aplicada pelo Lovable; o arquivo já está em `supabase/migrations/`, mas não se provou que é igual ao de produção (P1.8a).
- 🕸️ Coletor do Radar não executa JS, descarta JSON/RSS/Atom como binário (`fetcher.ts`) e esbarra em anti-robô (Fundatec, `*.selecao.net.br`); DOU e Querido Diário falham pela nuvem. Antes de renderizar, ache a lista estática da banca: `docs/RADAR_CONCURSOS.md` ("Fontes conferidas") e P1.17a.
- 🔐 `auth-email-hook` e `.lovable/` são do Lovable — não editar (o guardrail bloqueia).
- 🧰 Subagente sem `tools` no frontmatter herda tudo da sessão (MCP e skills de plugins) e paga em tokens; agente novo nasce com `tools`, `model` e `effort` (D16).
- 🧩 `disallowed-tools` de skill vale só no turno em que ela roda; teste com pasta temporária exige pasta confiável em `.claude.json` e `HOME` fora dela (`ops/agentes/skills.test.mjs`).
- 🧾 Front ainda chama Radar e `get_my_payment_orders` por cliente sem tipos, embora `types.ts` já tenha as tabelas (P1.8k).
- 🧷 Questão já publicada se revisa **na mesma posição e com o mesmo gabarito** (`selected_index` guarda o índice marcado): conteúdo com `k`/`fixa` gravados por `scripts/build-question-revision.mjs`, nunca à mão; a fábrica é revisada por `id` + `content_hash` em `content/.../revisoes/`. O seed embaralha sem olhar a explicação, então explicação autoral que cita letra fica errada (a auditoria recusa). Os JSON de conteúdo têm dois estilos (uma chave por linha / uma questão por linha): grave com `formatContentJson(data, raw)`.
- 💳 Relatos de implantação nos PRs #18, #20, #22 e #24 divergem entre branches; confronte com migrations e versões publicadas antes de confiar (P1.8p).

---

## Backlog priorizado
<!-- P1 em diante, com detalhe: docs/colaboracao/backlog.md (números fixos). Justificativa: docs/ARQUITETURA_MULTIAGENTE.md §10 -->

- **P0 — fazer já (dono aprova):**
  1. Conferir a migration `20261116120000` e as versões publicadas de `generate-track-questions`, `essay-review` e `ai-mentor`; confirmar com o dono antes de aplicar ou mexer em secrets (D4).
  2. Acompanhar 7 dias de `ai_runs` (disputa, aprovação, custo) antes de ajustar modelos.
  3. ECA Digital: inventário de dados de menores, base legal, verificação de idade e supervisão (D6).
  4. Conferir `20261117120000_radar_concursos.sql` e a publicação de `radar-concursos` (D4); depois, Admin → Radar → Verificar agora e ampliar fontes com o `curador-conteudo`.
  5. `pagamentos` e Financeiro acompanham em homologação uma compra de Plus e uma de Passe (checkout → acesso → comissão) e registram divergências (D11).
  6. **Login em produção** (handoff de 2026-11-19): o DNS de `rxsovhyimflzvxggppal.supabase.co` dava `NXDOMAIN` e o Lovable Cloud acusava `database is possibly not accessible`. O responsável do projeto original no Lovable Cloud restaura o acesso (sem trocar para o homônimo do Supabase pessoal); depois o `tester` confirma DNS e login até a página protegida.
  7. **Questões sem pista (Câmara de Cuiabá, prova em 20/12):** o dono aplica no Lovable a migration
     `20261128120000_revisao_pistas_cmc26.sql` e publica `generate-track-questions` (portão novo). Até a
     publicação, a fábrica antiga segue publicando com a correta mais longa em ~50% das questões (~90/dia),
     e cada dia a mais aumenta o que o teto de 35% por matéria tira de circulação. Projeção em 28/11 (só SELECT):
     rede de segurança inativa ~8 (7 com pista + o Venn errado) e o teto ~12 em Sonorização; o resto fica em 14–35%.
     Conferir as NOTICE da migration (esperado: 0 autorais e 0 da fábrica com pista; banco antigo ~22, P1.8r).
     Ordem entre as duas: indiferente.
- **P1** (detalhe em [docs/colaboracao/backlog.md](docs/colaboracao/backlog.md)): 4 auditar `ia_diaria` (pista de tamanho e explicação com letra: feito em 2026-11-28; gabarito em lote: falta) · 5 harness Vitest do front · 6 painel de custo/lições de IA · 7 reportes viram lições · 8 Sentry e alerta de 402/falhas · 8a `plus_internal_grants` vs produção · 8b Mercado Pago pronto e desligado · 8c PGlite na CI · 8d Mercado Pago fase 4 · 8e exclusão de conta no app · 8f movimento reduzido · 8g consentimento antes do modelo · 8h Radar publica fatos sem revisão · 8i Radar `nome`/`esfera` sem portão · 8j Mercado Pago prévia/lembretes · 8k docs defasados e `radarDb` · 8l campanha do simulado · 8m testar skills dos cargos · 8n licença ORA 2.3 · 8o Firecrawl `proxy: basic` · 8p Stripe/PRs de implantação · 8q hook hawkscan · 8r banco antigo (sem matéria) com pista · 8s erradas caricatas e métrica de chute.
- **P2** (mesmo arquivo): 9 FSRS · 10 TRI · 11 Mentor com ferramentas · 12 app nas lojas (D5). **Referências:** 13–20 (17a: coletor JSON/RSS do Radar). **Pilotos do radar:** 21 Firecrawl (sem fonte-alvo; dono aplica `20261123120000` e `20261124120000`) · 22 elephant-goldfish · 23 unslop no Quiz · 24 ts-reset (`quizSession.ts:48`). **P3:** B2B, CAT, MCP de conteúdo.

---

## Handoff mais recente
<!-- Sempre o topo = o mais recente. Template: docs/colaboracao/handoff-template.md -->

### 2026-11-28 · Fim da pista de tamanho nas questões da Câmara de Cuiabá (`curador-conteudo` + `engenheiro-ia` + `supabase-db`)

- **Objetivo da sessão:** reporte de alunos — acertavam "no automático" porque a correta era a alternativa mais longa. Revisar todas as questões da trilha e endurecer a fábrica para as próximas, no padrão da Selecon ([PR #37](https://github.com/jleonardopl1/levelup-exams/pull/37)).
- **Diagnóstico:** correta mais longa em 66% das autorais (acaso = 25%, razão média 2,07×) e 51% das `ia_diaria`; 10% das explicações da fábrica citavam letra (algumas erradas após o embaralhamento).
- **O que mudou:** régua única `generate-track-questions/length-cue.ts` (calibrada em provas reais da Selecon/Cuiabá 2024; regras em `rules/stack/content-questions.md`); portão, teto por matéria (`longestBudget`), prompts `elaborador`/`revisor@2026-11-24` e numéricas em ordem crescente na fábrica; `scripts/audit-questions.mjs` no `test:unit` e no seed; 19 matérias autorais + lote de 11/11 reescritos (correta mais longa 7–31% por matéria, 0 com pista, gabarito e posição iguais; fábrica em produção fica em 14–35% depois da migration); 19 matérias da fábrica revisadas por `id` + `hash` (`revisoes/2026-11-24/`); migration `20261128120000` gerada por `scripts/build-question-revision.mjs` (rede de segurança, teto por matéria e função `question_length_cue`).
- **Testado:** `test:unit` (110, 0 falhas; guardrail verde), `deno test` da fábrica (34), `deno check`, typecheck, lint (0 erros); PGlite `supabase/tests/question-revision.validate.mjs` (produção: posição e gabarito preservados, reaplicar revisão/seed não muda nada, teto 5/15; banco novo sem pista; paridade JS × SQL); `id`/`hash` das 234 revisões da fábrica conferidos em produção (só SELECT; todas casam e estão ativas); migration reproduzível (`--base 2442cf4`).
- **Não testado:** a migration no banco real e a fábrica nova com modelo de verdade.
- **Decisões tomadas:** nenhuma D nova; régua e estilo em `rules/stack/content-questions.md`.
- **Armadilhas novas:** revisão na mesma posição (`k`/`fixa`), seed que embaralha sem olhar a explicação, dois estilos de JSON.
- **Bloqueios / pendências:** dono aplica a migration e publica a função (P0.7); P1.8r e 8s; dúvidas de conteúdo listadas no PR #37.
- **Próximo passo sugerido:** depois da publicação, rodar o SELECT de pista por matéria (PR #37) por 7 dias e o `curador-conteudo` tratar o P1.8s.

### 2026-11-28 · Compactação do estado vivo e plugins da conta (`gerente-contexto` + `coordenador`)

- **Objetivo da sessão:** compactar *Decisões ativas*, *Armadilhas* e *Backlog* (meta: as três seções ≤ 10 KB).
- **O que mudou:** D1–D16 em 1–2 linhas, mesmos números. Backlog P1–P3 e blocos de referências e do radar foram para `docs/colaboracao/backlog.md` (mesmos números; entram 8o–8q, vindos de armadilhas e do handoff de 2026-11-23). Armadilhas estáveis subiram para `rules/stack/deno-edge-functions.md`, `typescript-react.md` e `sql-rls.md`. Saíram: tabelas Radar/MP "ausentes de `types.ts`" (já estão no arquivo) e "Migration sem arquivo" (o arquivo existe). Handoff de 2026-11-23 retirado.
- **Testado:** `bun run test:unit` → 106 aprovados, 2 pulados, 0 falhas; fichas, skills, referências e radar validados (links ok). Arquivo de 33.081 para 12.885 bytes; D1–D16 e todos os números do backlog conferidos por script. Só conferi por busca no código: `types.ts` com `radar_sources`, `payment_orders` e `get_my_payment_orders`; `typecheck` com `-p`; ausência de `prefers-reduced-motion` em `src/`.
- **Plugins (D17):** 204 dos 234 plugins sincronizados da conta ficam desligados neste repositório (custo fixo medido de ~43 mil tokens por sessão, 1.684 skills, 119 agentes, 294 servidores MCP e 44 hooks); ficam 30 de desenvolvimento, da stack e das áreas de negócio. `claude plugin list` confirma 31 ligados (há dois `figma@synced`).
- **Não testado:** efeito numa sessão nova (settings são lidos ao abrir); desligar na conta do claude.ai é com o dono.
- **Decisões tomadas:** D17.
- **Armadilhas novas:** nenhuma.
- **Bloqueios / pendências:** o dono desliga plugins e conectores sem uso (custo fixo por sessão).
- **Próximo passo sugerido:** orquestrador roda os validadores e corrige links; `frontend` resolve o P1.8k (`radarDb`).

### 2026-11-27 · Modelo por faixa e economia de tokens (`coordenador` + `gerente-contexto`)

- **Objetivo da sessão:** reduzir tokens e usar o modelo adequado por faixa.
- **O que mudou:** os 17 agentes saem de `model: inherit` para `model` e `effort` por faixa; os 9 sem `tools` ganham lista explícita, sem MCP nem `Agent`. `explore.md` substitui o Explore embutido (Haiku) e `.claude/settings.json` define `CLAUDE_CODE_SUBAGENT_MODEL=sonnet`. Gatilhos e economia em `.claude/agents/README.md`. Handoffs de 10 para 3.
- **Testado:** `bun run test:unit` → 106 aprovados, 2 pulados, 0 falhas; fichas, skills, referências e radar validados; `model`, `effort` e `tools` dos 18 agentes conferidos por script.
- **Não testado:** a escolha real de modelo numa sessão nova; se todo modelo aceita o mesmo `effort`.
- **Decisões tomadas:** D16.
- **Armadilhas novas:** subagente sem `tools` herda tudo.
- **Bloqueios / pendências:** o custo fixo vem de plugins e conectores da conta, fora do repositório; só o dono desliga, no claude.ai.
