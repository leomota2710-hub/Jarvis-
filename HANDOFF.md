# Estado atual

Só o que vale hoje, em até 150 linhas. Regras em [AGENTS.md](AGENTS.md), ordem em [ROADMAP.md](ROADMAP.md), detalhes de cada
entrega em [notas/](notas/README.md) e [CHANGELOG.md](CHANGELOG.md). O HANDOFF antigo está em [docs/historico/](docs/historico/HANDOFF-2026-12-27.md).

Atualizado em 28/12/2026, sobre a `main` `72b85ca`, no último commit do PR 48.

## Na `main`

**v0.51.2.3**, PR 48. Este texto entra na `main` junto com ela; antes do merge, vale a v0.51.2.2.

- Toda leitura da voz da OpenAI é conferida com o texto antes de tocar. Se não conferir, a voz do Mac lê, sem segunda cobrança. [Nota](notas/v0.51.2.3.md).
- Um verificador só, `renderer/voice-check.js`. O briefing e a 3C usam o mesmo, sem cópia.
- O ChatGPT aprovou tecnicamente o código no `f2e2bd7`.
- **Pendente:** a voz verdadeira no Mac do Leonardo e quantas leituras vão para a voz do Mac.

**v0.51.2.2**, PR 47, merge `72b85ca`, do commit `68c76f9`.

- Oito correções recuperadas do PR 12, cada uma com teste de regressão. [Nota](notas/v0.51.2.2.md).
- **Até a v0.51.3,** nenhuma ordem ao próprio JARVIS sai pela voz ao vivo, por decisão do Leonardo. No chat e na voz clássica, sim.
- O JARVIS não agenda ordens: "só amanhã" espera um sim e, depois dele, começa na hora.
- **No Mac do Leonardo, 28/12, validação parcial:** um roteiro de seis passos enviado na conversa do projeto, que não é o da nota. Ele relatou cinco certos. No outro, uma missão pedida por voz terminou, mas o JARVIS ficou preso em "Speaking". **A trava continua aberta,** com correção em PR próprio, e o modo de voz usado não foi confirmado.
- **Exceção do Leonardo, só para esse commit:** o merge não esperou `edit` e `update`, sem máquina no GitHub. **Não é regra.** A validação continua pendente.

**Antes delas:** v0.51.2.1 (PR 43, merge `8e21905`) e Engineering Foundation (PR 44, merge `242c4a3`). As duas entraram sem `edit` e `update`, por exceção do Leonardo só para aqueles commits. **Não é regra.** [Registro](https://github.com/leomota2710-hub/Jarvis-/pull/43#issuecomment-8119564296). A validação continua pendente.

**Proteção:** `main` e `backup/*` estão protegidas desde 27/12/2026, 23:54 UTC, conferidas só lendo. Um PR precisa estar em dia com a `main`, com `test`, `app` e `resultado` verdes e as conversas resolvidas.

## Em andamento

| Trabalho | Quem | Situação |
| --- | --- | --- |
| Trava em "Speaking" na entrega dos agentes | Claude | Em correção, em branch própria |
| `edit` e `update` no Mac Intel | Claude | Pendentes para a v0.51.2.1, a Engineering Foundation, a v0.51.2.2 e a v0.51.2.3. Esperam uma máquina do GitHub |
| Uso diário A e B | Claude | PR 49, respostas sobre o dia, e PR 50, interrupção e eco. Em rascunho, em revisão |

## A seguir, nesta ordem

1. **Uso diário A e B** (PRs 49 e 50), por decisão do Leonardo em 27/12/2026. O briefing simplificado é opcional: só entra se couber sem atrasar o teste.
2. **Corte e cinco dias de uso real,** de 30/12 a 03/01, com o que estiver aprovado na `main`. O que ficar em branch não faz parte do uso real, e nenhuma função nova entra nesse período.
3. **v0.51.3.** Chat, chaves de API e autorizações de gasto no processo principal, em três entregas: 3A autorizações, 3B texto, 3C voz e chaves. O contrato da 3A está no PR 1 do `jarvis-cortex`, aprovado tecnicamente no `4ef6e81`. A 3C reúne a voz única, a Cedar original, em um ponto só. Até lá valem os limites de hoje.
4. **Primeira etapa completa do novo briefing.** O design não muda até o fim dos cinco dias de uso.
5. **Development Studio,** com o design já preparado pelo ChatGPT, só se as etapas anteriores estiverem concluídas e validadas.

**Calendário decidido pelo Leonardo em 27/12/2026:** construção em 28/12; testes no Mac e correções em 29/12; Operational Readiness, cinco dias de uso real, de 30/12 a 03/01, com uma versão estável e as melhorias em branches separadas; relatório dele e novas prioridades em 03/01. Nenhum critério de segurança, teste ou autorização diminui por causa das datas. Detalhe no [ROADMAP](ROADMAP.md).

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

- **Leituras em voz alta:** usar "•" nas listas com números que o app monta, e mandar o texto ambíguo direto para a voz do Mac, sem a tentativa paga. Medir antes. Na 3C, tirar dos testes os eventos sem identidade.
- **`scripts/version.js`** grava seis arquivos um a um. Um erro de disco no meio pode deixar parte deles na versão nova; a recuperação está no procedimento de entrega.
- **Editor de vídeo:** os testes no Mac chamam os módulos direto e não provam todo o caminho entre a janela e o processo principal.
- **Electron 46** retira o `safeStorage` síncrono. Antes de trocar, migrar `credentials.js` e `memory-sealed.js`.
- **Troca de motor no macOS:** o chaveiro pede a senha do Mac uma vez, inclusive na volta para o motor antigo.
- **Desenho em WebGL no Mac Intel:** cor com opacidade zero pode não aparecer. As regras estão no HANDOFF arquivado, em "O problema de desenho no macOS".
- **Memórias apagadas** continuam nas cópias antigas até 14 cópias novas as substituírem.
- **`mountMemory`**, em `renderer/observatory.js`, está sem uso.

## Para voltar atrás

- Antes da v0.51.2.3, a `main` era `72b85ca` (v0.51.2.2).
- Antes da v0.51.2.2, a `main` era `8d20597` (v0.51.2.1).
- Antes da v0.51.2.1, a `main` era `ba6c5b5` (v0.51.2).
- Branches guardadas, que nunca devem ser apagadas: `backup/v0.33.0`, `v0.33.1`, `v0.38.1`, `v0.47.0-before-neural-20261226`, `v0.48.1`, `v0.49.1-before-briefing-20261226`, `v0.49.2`, `v0.49.3-before-atlas-20261226`, `v0.49.5-before-briefing-20261226` e `v0.50.0`.
- Pasta oficial no Mac: `~/Downloads/jarvis-main`. As mais antigas são histórico.
