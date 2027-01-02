# Pendências, dívidas e como voltar atrás

Consultar quando o trabalho tocar validação, voz, testes, manutenção ou rollback. O estado do dia está no [HANDOFF](../HANDOFF.md).

## O que ainda não foi provado

- **No Mac do Leonardo:** conversa e microfone reais no código consolidado, chaveiro real na troca/volta do motor, resposta a contradição por voz, cofre verdadeiro, aviso semanal e revisão semanal com perfil verdadeiro. A conversa ao vivo paga está pausada e não deve ser ligada para o ensaio.
- **Com IA ou contas reais:** a linha de vídeos até o fim, o Editor com uma gravação do iPhone, o Argos com a chave do Google, Community e Funnel, e as leituras novas da Garmin.
- **Medidas que faltam:** custo real por hora de conversa, desempenho e temperatura no Mac Intel, eco dos alto-falantes.
- **Falhas de segurança abertas:** só no `jarvis-cortex`, em `incidents/`.

## Falta revisão independente do ChatGPT

v0.33.1 a v0.38.1, v0.40.x, v0.42.0, v0.42.1, v0.43.0 e v0.45.0 a v0.47.0, feitas pelo Claude; as correções do Claude na v0.38.2 e na
v0.48.1; e o Sentinel (v0.49.3). O que conferir em cada uma está no [HANDOFF arquivado](historico/HANDOFF-2026-12-27.md). As v0.39.0 e v0.41.0 foram revistas no PR 12.

## Manutenção futura

- **Notificações do sistema:** recusa observada no Electron 45.8.2, investigação separada; não foi provada a causa.
- **Voz:** reconhecimento nos primeiros instantes com áudio constante, observado no roteiro `restart`; falta teste real. O texto fica escrito se Cedar não estiver disponível. A voz local e a voz do Mac não são opções de leitura nesta versão.
- **Testes do app no Mac Intel:** em paralelo houve falhas intermitentes, inclusive `voice`, `agent-tests` e `exception` no relato do Mac, e `memory-review` em outras rodadas. Roteiros individuais passaram conforme a nota do PR 56, mas não há prova de estabilidade no SHA operacional. [PR 57](https://github.com/leomota2710-hub/Jarvis-/pull/57) é a investigação isolada; não considerar resolvido antes de revisão, CI e reteste aplicável.
- **Contrato v0.51.3:** revisar diferenças entre a arquitetura de proteção atual e o contrato de gastos, texto, voz e chaves no Cortex. Não fechar falhas de segurança sem prova e registro privado.

**Eco da voz**, em PR próprio, depois de medir com os alto-falantes do Mac. A investigação está na [nota da v0.51.2.2](../notas/v0.51.2.2.md).

Ressalvas não bloqueantes da [revisão do PR 43](https://github.com/leomota2710-hub/Jarvis-/pull/43#pullrequestreview-6520955483), sem mudança agora:

1. `test/e2e/try-notes.js`: a linha "VOZ" é um diagnóstico lido a cada 1 segundo no texto do histórico. Pode ficar desatualizada se a janela fechar logo, e não é uma conferência automática.
2. No mesmo arquivo, a lista de endereços permitidos inclui a rota `realtime` da OpenAI, embora o roteiro desligue esse modo. Restringir.
3. O teto de US$ 0,20 desse teste é contado pelo app e pode ser passado com um sim explícito. Não é um limite do provedor.

Outras:

- **`scripts/version.js`** grava seis arquivos um a um. Um erro de disco no meio pode deixar parte deles na versão nova; a recuperação está no procedimento de entrega.
- **Editor de vídeo:** os testes no Mac chamam os módulos direto e não provam todo o caminho entre a janela e o processo principal.
- **Electron 46** retira o `safeStorage` síncrono. Antes de trocar, migrar `credentials.js` e `memory-sealed.js`.
- **Troca de motor no macOS:** o chaveiro pede a senha do Mac uma vez, inclusive na volta para o motor antigo.
- **Desenho em WebGL no Mac Intel:** cor com opacidade zero pode não aparecer. As regras estão no [HANDOFF arquivado](historico/HANDOFF-2026-12-27.md), em "O problema de desenho no macOS".
- **Memórias apagadas** continuam nas cópias antigas até 14 cópias novas as substituírem.
- **`mountMemory`**, em `renderer/observatory.js`, está sem uso.

## Para voltar atrás

- Antes do PR 56, a main era `75d5637`.
- Antes da consolidação, a main era `72b85caa81111f1fc7111d9c76120bf66eb80487` (v0.51.2.2); o candidato de código, `e6c5fa8376a12247e3e2e657deeb0410e25b655b`. Para reverter código, usar PR, sem reset ou restauração de dados pessoais.
- Antes da v0.51.2.2, a `main` era `8d20597` (v0.51.2.1).
- Antes da v0.51.2.1, a `main` era `ba6c5b5` (v0.51.2).
- Branches guardadas, que nunca devem ser apagadas: `backup/v0.33.0`, `v0.33.1`, `v0.38.1`, `v0.47.0-before-neural-20261226`, `v0.48.1`, `v0.49.1-before-briefing-20261226`, `v0.49.2`, `v0.49.3-before-atlas-20261226`, `v0.49.5-before-briefing-20261226` e `v0.50.0`.
- Pasta oficial pretendida no Mac: `~/Downloads/jarvis-main`. Antes de atualizar, verificar branch, SHA e alterações locais; não limpar worktrees nem substituir perfis ou cofres. A consolidação do GitHub não instala o build no Mac.
