# Estado atual

Só o que vale hoje, em até 150 linhas. Regras em [AGENTS.md](AGENTS.md), ordem em [ROADMAP.md](ROADMAP.md), detalhes em [notas/](notas/README.md) e [CHANGELOG.md](CHANGELOG.md). O HANDOFF anterior está no histórico Git da main em 72b85ca.

Atualizado em 02/01/2027. Referência de código operacional auditada: `f4ee93d89cd82d6c3984a910232309db342d3c81` (merge do PR 56 em 01/01). A main é a única linha de integração; o SHA identifica o candidato de uso, não prova qual build está aberto no Mac. Alterações exclusivamente documentais não mudam a versão do app.

## Estado da main — v0.51.2.4

Entrou pelo [PR 54](https://github.com/leomota2710-hub/Jarvis-/pull/54) (merge 4da0455, [nota](notas/consolidacao-operacional.md)), com os PRs 52 e 53. Depois, o [PR 55](https://github.com/leomota2710-hub/Jarvis-/pull/55) (merge 75d5637, [nota](notas/tetos-nao-salvos.md)) fez a Ficha avisar quando o teto não é salvo. O [PR 56](https://github.com/leomota2710-hub/Jarvis-/pull/56) foi integrado em `f4ee93d` e separou a configuração dos tetos da gravação de memória. Não é a v0.51.3 planejada nem uma release publicada.

- Orçamento, reservas, credenciais e chamadas a provedores no processo principal; limite zero ou inválido bloqueia usos pagos. Compartilhamento de dados tem autorizações próprias.
- Ordens futuras e duvidosas esperam autorização; não há agendador novo.
- Busca de memória mais seletiva. Inglês inicial, adaptação ao português brasileiro, Cedar como única voz falada. Sem Cedar disponível ou orçamento, a resposta fica escrita.
- Talk explica o bloqueio nas três visualizações; Mini View e inicialização da guarda estabilizadas.
- **GO condicionado:** conversa, briefing e Cedar sob supervisão, dentro dos limites e permissões definidos pelo usuário. **NO-GO:** missões autônomas, voz ao vivo paga (pausada) e uso irrestrito. O contrato completo da v0.51.3 ainda não foi validado.

## PR 56 — integrado: tetos com a gravação de memória desligada

[PR 56](https://github.com/leomota2710-hub/Jarvis-/pull/56), [nota](notas/tetos-memoria-desligada.md). A Ficha salva o par de tetos mesmo com a gravação de memória desligada; aumentar continua perguntando no Mac. Sem mudança de versão nem de CHANGELOG.

- GO técnico do revisor em 0e83c40, limitado aos dois casos residuais. O commit de documentos exige nova conferência e checks próprios.
- Teste manual no Mac relatado pelo Leonardo em 01/01/2027; limites na nota.
- GitHub confirma merge em `f4ee93d89cd82d6c3984a910232309db342d3c81`; isso não certifica o perfil real nem que os testes intermitentes estejam resolvidos.

## Histórico imediatamente anterior

- v0.51.2.2: PR 47, merge 72b85ca, oito correções com regressões; [nota](notas/v0.51.2.2.md).
- v0.51.2.1: PR 43, merge 8e21905; clique/tecla por alteração de decisão; [DECISIONS.md](DECISIONS.md).
- Engineering Foundation: PR 44, merge 242c4a3; regras e versionamento. As exceções do Leonardo para falta de runner Mac nos PRs 43/44 eram só para aqueles commits. Não se aplicam a esta entrega.

## A seguir, nesta ordem

1. **Operational Readiness:** uso diário supervisionado da versão aprovada; relatório e decisão de próximos passos. Preservar os dados e manter o candidato único.
2. **Security Foundation / v0.51.3:** conferir o contrato completo (3A, 3B e 3C) e os registros técnicos no Cortex; validar proteções, custo, credenciais, privacidade e voz antes de liberar mais funções. Não confundir a consolidação com a conclusão desta etapa.
3. **Personal Intelligence:** memória privada, briefing e experiência diária; trabalho por PR, após estabilização, com aprovação própria.
4. **Development Studio:** preservar o design já preparado; só iniciar após as etapas anteriores e autorização.

**Semana operacional: 01–07/01/2027**, em uso supervisionado. Registrar dias efetivos e veredito no encerramento; não presumir sete dias concluídos. Preparação da Security Foundation em branches isoladas pode ocorrer em paralelo; implementação/integração depende dos gates e aprovações do roadmap. Não atualizar o Mac durante a semana sem acordo específico. O calendário original de cinco dias está preservado no ROADMAP.

## PRs e branches

| PR | Situação / ação |
| --- | --- |
| 57 | Investigação dos testes do app no Mac Intel; draft isolado, sem alteração do candidato até revisão e aprovação |
| 52–56 | Integrados à main |
| 48–51 | Linha divergente de refinamento diário; preservar e reavaliar, não fazer merge automático |
| 12 | Achados tratados em parte na nota v0.51.2.2; não integrar a branch antiga |
| 14, 36 | Material histórico/referência, não integrar diretamente; fechamento somente com autorização |
| 41 | Development Studio: intenção preservada no roadmap, fora do escopo operacional atual |

A proteção da main e dos backups deve permanecer; nunca desativar proteções. Não apagar branches divergentes ou backups. Inventário auditado: [mapa do repositório](docs/REPOSITORY.md), [snapshot de branches](docs/historico/branch-inventory-2027-01-02.md). As 38 ancestrais saem do fluxo ativo por classificação; nenhum ref é apagado.

## O que ainda não foi provado

- **No Mac do Leonardo:** conversa e microfone reais no código consolidado, chaveiro real na troca/volta do motor, resposta a contradição por voz, cofre verdadeiro, aviso semanal e revisão semanal com perfil verdadeiro. A conversa ao vivo paga está pausada e não deve ser ligada para o ensaio.
- **Com IA ou contas reais:** a linha de vídeos até o fim, o Editor com uma gravação do iPhone, o Argos com a chave do Google, Community e Funnel, e as leituras novas da Garmin.
- **Medidas que faltam:** custo real por hora de conversa, desempenho e temperatura no Mac Intel, eco dos alto-falantes.
- **Falhas de segurança abertas:** só no `jarvis-cortex`, em `incidents/`.

## Falta revisão independente do ChatGPT

v0.33.1 a v0.38.1, v0.40.x, v0.42.0, v0.42.1, v0.43.0 e v0.45.0 a v0.47.0, feitas pelo Claude; as correções do Claude na v0.38.2 e na
v0.48.1; e o Sentinel (v0.49.3). O que conferir em cada uma está no HANDOFF arquivado. As v0.39.0 e v0.41.0 foram revistas no PR 12.

## Manutenção futura

- **Notificações do sistema:** recusa observada no Electron 45.8.2, investigação separada; não foi provada a causa.
- **Voz:** reconhecimento nos primeiros instantes com áudio constante, observado no roteiro `restart`; falta teste real. O texto fica escrito se Cedar não estiver disponível. A voz local e a voz do Mac não são opções de leitura nesta versão.
- **Testes do app no Mac Intel:** em paralelo houve falhas intermitentes, inclusive `voice`, `agent-tests` e `exception` no relato do Mac, e `memory-review` em outras rodadas. Roteiros individuais passaram conforme a nota do PR 56, mas não há prova de estabilidade no SHA operacional. [PR 57](https://github.com/leomota2710-hub/Jarvis-/pull/57) é a investigação isolada; não considerar resolvido antes de revisão, CI e reteste aplicável.
- **Contrato v0.51.3:** revisar diferenças entre a arquitetura de proteção atual e o contrato de gastos, texto, voz e chaves no Cortex. Não fechar falhas de segurança sem prova e registro privado.

**Eco da voz**, em PR próprio, depois de medir com os alto-falantes do Mac. A investigação está na [nota da v0.51.2.2](notas/v0.51.2.2.md).

Ressalvas não bloqueantes da [revisão do PR 43](https://github.com/leomota2710-hub/Jarvis-/pull/43#pullrequestreview-6520955483), sem mudança agora:

1. `test/e2e/try-notes.js`: a linha "VOZ" é um diagnóstico lido a cada 1 segundo no texto do histórico. Pode ficar desatualizada se a janela fechar logo, e não é uma conferência automática.
2. No mesmo arquivo, a lista de endereços permitidos inclui a rota `realtime` da OpenAI, embora o roteiro desligue esse modo. Restringir.
3. O teto de US$ 0,20 desse teste é contado pelo app e pode ser passado com um sim explícito. Não é um limite do provedor.

Outras:

- **`scripts/version.js`** grava seis arquivos um a um. Um erro de disco no meio pode deixar parte deles na versão nova; a recuperação está no procedimento de entrega.
- **Editor de vídeo:** os testes no Mac chamam os módulos direto e não provam todo o caminho entre a janela e o processo principal.
- **Electron 46** retira o `safeStorage` síncrono. Antes de trocar, migrar `credentials.js` e `memory-sealed.js`.
- **Troca de motor no macOS:** o chaveiro pede a senha do Mac uma vez, inclusive na volta para o motor antigo.
- **Desenho em WebGL no Mac Intel:** cor com opacidade zero pode não aparecer. As regras estão no HANDOFF arquivado, em "O problema de desenho no macOS".
- **Memórias apagadas** continuam nas cópias antigas até 14 cópias novas as substituírem.
- **`mountMemory`**, em `renderer/observatory.js`, está sem uso.

## Uso diário e identificação

Na pasta oficial, verificar sem editar: `git branch --show-current`, `git rev-parse HEAD`, `git status --short`, `node -p "require('./package.json').version"`. Para abrir: `npm start`. Se SHA ou árvore local divergirem, registrar primeiro; não fazer reset, pull, checkout, instalação ou migração por conta própria durante o ensaio. Nunca incluir dados pessoais em relatos públicos.

## Para voltar atrás

- Antes do PR 56, a main era `75d5637`.
- Antes da consolidação, a main era `72b85caa81111f1fc7111d9c76120bf66eb80487` (v0.51.2.2); o candidato de código, `e6c5fa8376a12247e3e2e657deeb0410e25b655b`. Para reverter código, usar PR, sem reset ou restauração de dados pessoais.
- Antes da v0.51.2.2, a `main` era `8d20597` (v0.51.2.1).
- Antes da v0.51.2.1, a `main` era `ba6c5b5` (v0.51.2).
- Branches guardadas, que nunca devem ser apagadas: `backup/v0.33.0`, `v0.33.1`, `v0.38.1`, `v0.47.0-before-neural-20261226`, `v0.48.1`, `v0.49.1-before-briefing-20261226`, `v0.49.2`, `v0.49.3-before-atlas-20261226`, `v0.49.5-before-briefing-20261226` e `v0.50.0`.
- Pasta oficial pretendida no Mac: `~/Downloads/jarvis-main`. Antes de atualizar, verificar branch, SHA e alterações locais; não limpar worktrees nem substituir perfis ou cofres. A consolidação do GitHub não instala o build no Mac.
