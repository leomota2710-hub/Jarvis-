# Estado atual

Só o que vale hoje, em até 150 linhas. Regras em [AGENTS.md](AGENTS.md), ordem em [ROADMAP.md](ROADMAP.md), detalhes de cada
entrega em [notas/](notas/README.md) e [CHANGELOG.md](CHANGELOG.md). O HANDOFF antigo está em [docs/historico/](docs/historico/HANDOFF-2026-12-27.md).

Atualizado em 27/12/2026, sobre a `main` `8d20597`, no último commit do PR 47.

## Na `main`

**v0.51.2.2**, PR 47. Este texto entra na `main` junto com ela; antes do merge, vale a v0.51.2.1.

- Oito correções recuperadas do PR 12, cada uma com teste de regressão: ordens duvidosas ou adiadas, destinatário confuso, relatórios por equipe, voz ao vivo, espera do microfone, Garmin e a virada do dia. [Nota](notas/v0.51.2.2.md).
- **Até a v0.51.3,** nenhuma ordem ao próprio JARVIS sai pela voz ao vivo, por decisão do Leonardo. No chat e na voz clássica, sim.
- O JARVIS não agenda ordens: "só amanhã" espera um sim e, depois dele, começa na hora.
- **Pendente:** `edit` e `update` no Mac Intel, por falta de máquina no GitHub, e a conversa ao vivo no Mac do Leonardo.

**v0.51.2.1**, PR 43, merge `8e2190528ce1dbf07d4d51146fd3a09931caba81`, do commit `78fd20d`.

- O microfone aberto não autoriza mais decisões por voz: cada mudança gasta um clique ou uma tecla. Contrato em `DECISIONS.md`.
- O ChatGPT aprovou tecnicamente o `78fd20d`. Os 536 testes passam na `main`.
- **Exceção do Leonardo, só para esse commit:** o merge não esperou os testes `edit` e `update` no Mac Intel do GitHub, que não conseguiu uma máquina. Ele se baseou nos testes anteriores aprovados, nos 536 testes atuais e na revisão independente, que confirmou não haver mudança no código do app. **Não é regra para outras versões.** [Registro](https://github.com/leomota2710-hub/Jarvis-/pull/43#issuecomment-8119564296).
- **Pendente:** `edit` e `update` ainda não rodaram para a v0.51.2.1.

**Engineering Foundation**, PR 44, merge `242c4a3dab5a847c0c8254f9b83c519dcd00034d`, do commit `169ea20`. A versão do app não mudou.

- Regras em `AGENTS.md`, uma nota por PR, versão em um lugar só e o app real testado em todo PR. [Nota](notas/engineering-foundation.md).
- O ChatGPT aprovou tecnicamente o `169ea20`. Os 560 testes e os nove roteiros passam na `main`.
- **Exceção do Leonardo, só para esse commit:** o merge não esperou `edit` e `update`, parados por falta de máquina no GitHub. A validação continua pendente. **Não é regra.**

## Em andamento

| Trabalho | Quem | Situação |
| --- | --- | --- |
| Proteção da `main` e dos backups | Leonardo configura, Claude confere só lendo | Instruções enviadas em 27/12/2026 |
| `edit` e `update` no Mac Intel | Claude | Pendentes para a v0.51.2.1, a Engineering Foundation e a v0.51.2.2. Esperam uma máquina do GitHub |

## A seguir, nesta ordem

1. **Proteção da `main` e dos backups.** O Leonardo configura. Passo a passo no `jarvis-cortex`, em `playbooks/`. A chave extra da `main` só depois de um ensaio que prove que nenhuma IA consegue desligá-la.
2. **v0.51.3.** Chat, chaves de API e autorizações de gasto no processo principal, em três entregas: 3A autorizações, 3B texto, 3C voz e chaves. O contrato da 3A está no PR 1 do `jarvis-cortex`, aprovado tecnicamente no `4ef6e81`. O Leonardo autorizou começar quando a v0.51.2.2 estiver na `main` e a proteção, confirmada.
3. **Refinamento do briefing e do uso diário.** Desenho com o ChatGPT, código com o Claude. O que muda ainda será definido com o Leonardo.
4. **Development Studio,** com o design já preparado pelo ChatGPT, só se as etapas anteriores estiverem concluídas e validadas.

**Calendário decidido pelo Leonardo em 27/12/2026:** construção em 28 e 29/12; Operational Readiness, cinco dias de uso real, de 30/12 a 03/01, com uma versão estável e as melhorias em branches separadas; relatório dele e novas prioridades em 03/01. Nenhum critério de segurança, teste ou autorização diminui por causa das datas. Detalhe no [ROADMAP](ROADMAP.md).

## PRs antigos abertos

| PR | O que fazer |
| --- | --- |
| 12 | Não integrar a branch. Cada achado está respondido na [nota da v0.51.2.2](notas/v0.51.2.2.md). Fecha com o OK do Leonardo |
| 14 | Texto guardado em [docs/historico/](docs/historico/PR-14-CINEMATIC-LOCK-IN.md). Pode ser fechado com o OK do Leonardo |
| 36 | Plano guardado em [docs/historico/](docs/historico/PR-36-EXECUTIVE-INTELLIGENCE.md). Pode ser fechado com o OK do Leonardo |
| 41 | Prioridade do Development Studio, resumida no ROADMAP. Continua aberto |

## O que ainda não foi provado

- **No Mac do Leonardo:** conversa ao vivo (realtime), resposta a uma contradição por voz, o cofre verdadeiro com as notas isoladas, o aviso semanal real e o uso da revisão semanal com o perfil verdadeiro.
- **Com IA ou contas reais:** a linha de vídeos até o fim, o Editor com uma gravação do iPhone, o Argos com a chave do Google, Community e Funnel, e as leituras novas da Garmin.
- **Medidas que faltam:** custo real por hora de conversa, desempenho e temperatura no Mac Intel, eco dos alto-falantes.
- **Falhas de segurança abertas:** só no `jarvis-cortex`, em `incidents/`.

## Falta revisão independente do ChatGPT

v0.33.1 a v0.38.1, v0.40.x, v0.42.0, v0.42.1, v0.43.0 e v0.45.0 a v0.47.0, feitas pelo Claude; as correções do Claude na v0.38.2 e na
v0.48.1; e o Sentinel (v0.49.3). O que conferir em cada uma está no HANDOFF arquivado. As v0.39.0 e v0.41.0 foram revistas no PR 12.

## Manutenção futura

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

## Para voltar atrás

- Antes da v0.51.2.2, a `main` era `8d20597` (v0.51.2.1).
- Antes da v0.51.2.1, a `main` era `ba6c5b5` (v0.51.2).
- Branches guardadas, que nunca devem ser apagadas: `backup/v0.33.0`, `v0.33.1`, `v0.38.1`, `v0.47.0-before-neural-20261226`, `v0.48.1`, `v0.49.1-before-briefing-20261226`, `v0.49.2`, `v0.49.3-before-atlas-20261226`, `v0.49.5-before-briefing-20261226` e `v0.50.0`.
- Pasta oficial no Mac: `~/Downloads/jarvis-main`. As mais antigas são histórico.
