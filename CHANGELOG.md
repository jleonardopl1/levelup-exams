# Changelog

## [Não lançado]

- Gasto previsível com IA: a geração automática de questões e o Radar de Concursos passam a ter um teto de 25% dos créditos mensais, gasto em ritmo estável ao longo do mês, para que o Mentor e a correção de discursivas dos alunos não fiquem sem saldo antes da renovação. As matérias específicas recebem 21 questões novas por semana (antes 42; cada uma já tem mais de 120 no banco), e o Radar verifica os editais no máximo duas vezes por semana quando o mês está apertado. [Teto e configuração](docs/TRILHAS.md)
- Geração automática de questões mais econômica, com o mesmo volume: a fábrica roda em dois disparos de madrugada (01h00 e 01h20 em Cuiabá) em vez de 24 espalhados por quatro horas, e nenhuma questão aprovada pelos revisores é mais descartada; o excedente de um dia conta para os seguintes, mantendo a média de 3 questões novas por matéria por dia (6 nas específicas). [Agendamento e custo](docs/TRILHAS.md)
- Questões da Câmara de Cuiabá sem "pista de tamanho": a alternativa correta deixou de ser, quase sempre, a mais longa e detalhada. Nas questões autorais, ela era a mais longa em 66% das vezes (o acaso seria 25%) e agora fica entre 7% e 31% por matéria (no máximo 35% nas geradas pela IA); marcar a mais longa ou descartar a maior e a menor rende o mesmo que chutar. As alternativas erradas passaram a trazer erros típicos de quem estudou pela metade, no estilo da Selecon, em vez de opções absurdas. As questões geradas pela IA foram revisadas do mesmo jeito, e explicações que citavam letras de alternativas (às vezes trocadas) passaram a explicar pelo conteúdo. O gabarito e a posição de cada alternativa não mudaram, então o histórico de respostas continua valendo. [Regras](rules/stack/content-questions.md)
- A fábrica de questões passa a recusar questão com a correta identificável pela forma e segue o padrão da banca: alternativas paralelas que completam o enunciado, numéricas em ordem crescente e teto de "correta mais longa" por matéria.
- O login avisa quando o serviço de autenticação está indisponível e oferece a opção de tentar novamente.
- Com uma sessão válida, o aluno segue para a página de destino mesmo se a consulta do avatar falhar. O login social valida o retorno da janela do provedor antes de aceitar a sessão.
- As dez áreas da operação e seus 69 especialistas têm descrições de cargo, supervisão, entregas e perfis utilizáveis localmente. [Organograma](docs/ORGANOGRAMA_OPERACIONAL.md)
- Cada um dos 79 cargos virou uma skill do Claude Code, acionada com `/` e o nome da ficha. As áreas encaminham ao especialista, e a skill só lê arquivos no turno em que é acionada. [Guia das skills](ops/agentes/README.md)
- As instalações de referência podem ser reproduzidas com as revisões identificadas em cada ficha. [Resultados dos 32 repositórios](docs/ANALISE_DAS_REFERENCIAS.md)
- O plano comercial define a primeira campanha com professores, os critérios de conversão e a homologação do Passe Concurso via Pix em um segundo provedor. [Crescimento e pagamentos](docs/CRESCIMENTO_E_PAGAMENTOS.md)
- Plano para aceitar Pix e o Plus anual em até 12x pelo Mercado Pago, ao lado das assinaturas da Stripe. [Mercado Pago](docs/MERCADO_PAGO.md)
- Pagamento pelo Mercado Pago pronto e desligado até a homologação: o Plus anual (12 meses, sem renovação automática) e o Passe Concurso podem ser pagos por Pix ou no cartão em até 12x. A página de Planos mostra a opção, confere o pagamento na volta do checkout, retoma um Pix em aberto e oferece a renovação nos últimos 30 dias. O admin vê vendas, estornos e pagamentos para revisar. Termos, Privacidade e FAQ descrevem a nova forma de pagamento. [Como ligar](docs/MERCADO_PAGO.md)
- Radar de repositórios: 62 repositórios e referências avaliados por faixa, com o que ativar agora, o que pilotar, o que guardar para depois (com gatilho) e o que descartar. Ativos no ambiente dos agentes: plugin `mattpocock-skills`, skills `/security-audit` e `guias-web-modernos` e as regras de mudança mínima. Nada de terceiros fica ativo sem avaliação registrada, e uma varredura semanal traz novidades com pedido de aprovação. [Radar](docs/RADAR_REPOSITORIOS.md)
- Radar de Concursos pronto para ler portais de banca montados por JavaScript (Cebraspe, Selecon) por um serviço de renderização, fonte a fonte e desligado até o dono configurar a chave. [Piloto](docs/RADAR_CONCURSOS.md)
- Radar de Concursos: as fontes do Cebraspe e da Selecon passam a ler listas estáticas (notícias do Cebraspe e lista de concursos do site do Instituto Selecon), sem serviço de renderização nem custo. As duas continuam desligadas até o dono aplicar a migration e decidir ligá-las. [Fontes conferidas](docs/RADAR_CONCURSOS.md)
- Skill `/unslop` (piloto) para auditar as telas de estudo contra a "cara de IA", com crédito ao autor. [Radar](docs/RADAR_REPOSITORIOS.md)
- Mercado Pago mais seguro antes de ligar: pagamento feito com credenciais de teste não vira acesso real nem receita, a homologação pode ficar restrita à equipe, o mesmo código de indicação não dá desconto em dois pedidos e a comissão só conta pagamento aprovado. O Passe Concurso aparece só para provas nos próximos 12 meses. [Revisão de segurança](docs/MERCADO_PAGO.md)
- Ambiente de agentes mais econômico: cada agente do Claude Code usa o modelo da sua demanda (Haiku na verificação e na busca, Opus no desenho de dados e na auditoria de segurança, Sonnet nos demais), com esforço e ferramentas próprios, e o estado vivo voltou a guardar só os handoffs recentes. [Agentes](.claude/agents/README.md)

## [1.3.1] - 2026-11-11 (revisão diária)

### Conteúdo
- +50 questões autorais na trilha da Câmara de Cuiabá 2026, distribuídas pelo peso de cada matéria no edital (Legislação 6, Português 5, Raciocínio Lógico 4, Informática 3, História e Geografia de MT 3, Técnico e Analista Legislativo 3 cada, demais matérias 1–2)
- Lotes diários em `content/trilhas/<slug>/diarias/AAAA-MM-DD.json`; o script gera uma migration própria por lote (a migration principal já foi aplicada e não roda de novo)

### Fixes
- Quiz: ao acabar o tempo, o aluno recebia nota 0 (o cronômetro chamava uma versão antiga da função de encerrar)
- Quiz: o último acerto era contado em dobro (10 de 10 virava 110%)
- Quiz: falha de rede ao salvar não prende mais o aluno na última questão; erro ao conferir resposta ou carregar questões agora aparece com opção de tentar de novo
- Tela branca após nova publicação: as telas recarregam uma vez sozinhas e há tela de erro com botão de recarregar
- App instalado: o cache nunca guarda uma página HTML no lugar de um arquivo JS/CSS
- Login e demais telas não baixam mais a biblioteca de gráficos (~100 KB a menos no celular)
- Página 404 em português; som de conquista não esgota mais o áudio no iPhone

## [1.3.0] - 2026-11-10

### Fixes
- Login social: GitHub, LinkedIn, Microsoft e Facebook estavam desativados no backend e davam erro "Unsupported provider". A tela de login agora mostra apenas os provedores ativos (lidos do backend) e o Microsoft/Outlook usa o login gerenciado do Lovable Cloud
- Erros na volta do login social viram mensagem em português e levam de volta ao login
- Assinatura: o checkout do Stripe abre na mesma aba (antes era bloqueado como pop-up no iPhone, Safari e no app instalado)
- Volta do pagamento confirma o Plus direto no Stripe antes de atualizar o perfil
- "Gerenciar assinatura" mostra o motivo real do erro

### Features
- Plano Free/Plus sincronizado com o Stripe a cada login (não depende só do webhook)
- App instalável no Android, iPhone e computador (PWA): ícones, tela cheia, atalhos, abertura offline do app
- Página `/instalar` ("Baixar o app") com instalação em um toque e passo a passo para iPhone
- Guia `docs/LOGIN_PAGAMENTO_APP.md` com o diagnóstico e os passos de configuração


## [1.2.1] - 2026-11-10

### Fixes
- Contas criadas pelo Google ficavam sem nome (o app mostrava "Estudante"/"Usuário"): o cadastro passa a usar o nome e a foto do provedor de login, e contas existentes sem nome foram preenchidas a partir dos dados do login
- Login pelo Google sempre abre a tela de escolha de conta (antes entrava direto com a conta ativa no navegador)
- Menu do usuário mostra o e-mail da conta logada

### Features
- Recuperação de senha: "Esqueci minha senha" no login e página `/redefinir-senha` (também permite que contas criadas pelo Google definam uma senha)
- Página de Configurações (`/configuracoes`): nome e foto, dados da conta (e-mail, formas de login, plano, nível de acesso), criar/alterar senha, sair de todos os dispositivos, lembretes e pedido de exclusão de conta


## [1.2.0] - 2026-11-10

### Features
- Admin Master: conta do dono da plataforma com controle exclusivo de níveis de acesso (admin, moderador, usuário), protegida contra revogação
- Painel admin reorganizado por nível de acesso (Master, Administrador, Moderador), com busca paginada, filtros (equipe, afiliados, Plus, banidos) e guia da hierarquia
- Gestão de afiliados pelo master: adicionar (por e-mail ou a partir de um usuário), editar comissão/desconto, pausar, remover, registrar pagamentos e ligar/desligar a autoinscrição de Top Players
- Novo dashboard do afiliado com KPIs: comissão do mês (vs. mês anterior), saldo a receber, conversões, receita, ticket médio, indicados ativos/retenção, visitas, taxa de conversão, ranking, gráfico mensal e funil
- Link de indicação `/?ref=CODIGO` com contagem de visitas e aplicação automática do código no checkout
- Atribuição real de vendas: o código de indicação é aplicado no checkout (cupom Stripe) e a comissão é registrada pelo webhook de forma idempotente

### Security
- Escrita direta do cliente em `user_roles`, `user_bans`, `referral_codes` (exceto autoinscrição) e `referral_uses` revogada; ações passam por RPCs com hierarquia validada no banco
- Moderadores e administradores só moderam usuários comuns; somente o master modera a equipe
- E-mails de usuários visíveis apenas para o master (LGPD)
- `admin-notify` relê o estado no banco antes de bloquear contas ou enviar e-mails
- Busca de auditoria sanitizada antes de montar o filtro do PostgREST


## [1.1.0] - 2026-11-10

### Features
- Trilhas de estudo por concurso, começando pela Câmara Municipal de Cuiabá-MT 2026 (Selecon): módulos de nível médio e superior, seletor de cargo, quadro de pesos do edital, projeção de nota, foco do dia e conteúdo programático por matéria
- Banco inicial de 1.091 questões autorais (19 matérias, no mínimo 50 por matéria e por nível)
- Seleção inteligente de questões (inéditas primeiro, depois erros), modo "Revisar erros" e "Novas da semana"
- Geração automática diária de questões novas (3 por matéria por dia) com passe revisor e agendamento via pg_cron
- Painel admin para acompanhar e disparar a geração


## [1.0.0] - 2026-03-05

### Features
- Sistema de quizzes com validacao server-side
- Gamificacao completa: pontos, niveis, conquistas, ranking
- Desafios diarios e sistema de recompensas
- Mentor IA com Gemini 2.5 Flash (exclusivo Plus)
- Assinaturas Free/Plus via Stripe
- Portal de gerenciamento de assinatura
- Painel administrativo (usuarios, questoes, metricas, audit logs)
- Sistema de indicacoes/afiliados
- Formulario de contato com email via Resend
- Notificacoes in-app

### Security
- CORS restrito por variavel de ambiente em todas as Edge Functions
- Sanitizacao HTML (XSS) em todos os templates de email
- Rate limiting em todos os endpoints publicos e admin
- RPC functions atomicas para prevenir race conditions
- Validacao de action types em endpoints administrativos
- Stripe webhook signature verification
- Price ID whitelist para checkout

### Performance
- Code splitting com React.lazy em todas as rotas
- QueryClient otimizado com staleTime e gcTime
- Vendor splitting no build (react, supabase, radix-ui, recharts)
- Polling de subscription reduzido de 1min para 5min
- Queries paralelas em processRewards (Promise.all)
- Indices de banco otimizados

### Code Quality
- TypeScript strict mode habilitado
- ESLint no-unused-vars como warning
- React StrictMode habilitado
- Error Boundary para tratamento de erros
- Utilidades compartilhadas nas Edge Functions (_shared/)
- Versoes de dependencias normalizadas nas Edge Functions
