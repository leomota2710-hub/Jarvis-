# Passagem de trabalho

Só informações técnicas próprias para um repositório público. A entrega mais recente fica no topo.

## v0.40.1: ajustes do fundador sobre a v0.40.0 (Claude, 24/12/2026)

**Situação:** mesmo pull request da v0.40.0. Aguarda teste no Mac, revisão e autorização do fundador.

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Tela inicial no espaço, três cenas | O fundo com serra não agradou | `renderer/space.js`, `renderer/command-center.css`, `renderer/index.html`, `renderer/app.js` |
| Animação de abertura, uma vez por dia | Pedido do fundador | `renderer/awaken.js`, `renderer/horizon.js` |
| Dourado só no JARVIS (`--gold`); o resto usa `--accent` | Pedido do fundador | todos os `.css`, `renderer/observatory.js`, `renderer/mission-ui.js`, `renderer/neural-void.js` |
| Gráficos no estilo de um relógio esportivo | Pedido do fundador | `renderer/healthcharts.js`, `renderer/health.css`, `renderer/garmin.js` (`fetchDay`) |

`assets/ridge-near.svg` saiu, porque só a tela inicial antiga usava. Nenhuma função foi retirada.

- **Verificado:** `npm test`; Electron real em Linux com Garmin simulado, inclusive a animação, o
  pulo por tecla e a passagem para o briefing.
- **Limites:** a API pessoal da Garmin não traz as fases do sono minuto a minuto nem o tempo por
  zona de cada atividade. O tempo por zona é calculado com as leituras de frequência do dia e
  aparece como aproximado. Três leituras novas são opcionais: se a chave não permitir, o gráfico
  avisa e o resto da página continua.
- **Não verificado:** Mac, chave real da Garmin nas três leituras novas.
- **Revisar:** `readings`, `zoneFloors` e `zoneSeconds` em `renderer/garmin.js`; a ordem entre
  `JarvisAwaken.done` e o briefing em `renderer/app.js`.

## v0.40.0: nova identidade visual (Claude, 24/12/2026)

**Situação:** em pull request. Aguarda teste no Mac, revisão do ChatGPT e autorização do fundador.
**Base:** `main` em `8506d16` (v0.38.1). A v0.39.0 está reservada para o ramo da compreensão de
pedidos; quem entrar em segundo lugar atualiza a partir da `main`.

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Paleta, letras, botões e estrutura em variáveis globais | Pedido do fundador | `renderer/styles.css`, `renderer/command-center.css`, `renderer/neural-void.css`, `renderer/observatory.css`, `renderer/hq.css`, `renderer/fonts/` |
| Luz do horizonte conforme a hora | Vida sem custo de animação | `renderer/sky.js`, `renderer/assets/ridge-*.svg` |
| Health redesenhada | Pedido do fundador | `renderer/health.css`, `renderer/health-ui.js`, `renderer/healthcharts.js`, `renderer/neural-void.js` (`mountain`, `lightLine`) |
| Legacy redesenhada | Pedido do fundador | `renderer/legacy.css`, `renderer/strategy-ui.js`, `renderer/app.js` (`legacyPages`, `renderProjectsPanel`) |
| Cartão alpino como mapa de relevo | A montanha passou para o topo de Health | `renderer/mission-ui.js` |

Nenhuma função foi retirada e o banco de metas não mudou.

### Verificação

- `npm test` e o Electron real em Linux, com Garmin e metas simulados, em inglês e português,
  de 900 x 640 a 1920 x 1080.
- Uso de processador em Linux, sem placa de vídeo, medido por alguns segundos: menor que na
  v0.38.1 nas telas inicial, Health e Legacy. Não substitui uma medição no Mac com Intel.
- **Não verificado:** Mac, dados reais do Garmin, Modo Eco em uso prolongado.

### O que a outra IA deve revisar

- `order` e `climbed` em `strategy-ui.js`: quais metas entram na cordilheira (até sete) e quais
  ficam na lista abaixo dela.
- `legacyPages` em `app.js`: cada aba copia o `dataset.gen` do painel, que os módulos conferem
  para não escrever em uma tela antiga.
- Regras antigas de `styles.css` que agora só valem para os modos Mini e Showcase.

## v0.38.1: entregas à vista (Claude, 24/12/2026)

**Situação:** na `main` (`8506d16`), com autorização do fundador. O fundador testou a v0.38.0 no Mac: os agentes
funcionam, mas o resultado ficava escondido. Ao fechar a área dos agentes, o app voltava à tela
inicial, que não mostra o chat.

- `refreshDock` em `renderer/app.js` desenha o aviso e o contador a partir das missões salvas.
  As já abertas ficam em `missionsSeen`, no armazenamento local.
- `core-mission-close` em `agent-core-store.js` encerra a missão cujo processo quebrou.
- Verificado no Electron em Linux com o Claude simulado. O aviso do macOS não foi testado em um Mac.

## v0.38.0: a empresa de agentes (Claude, 24/12/2026)

**Situação:** na `main`, junto com a v0.38.1. O fundador testou missões reais no Mac. Falta a revisão do ChatGPT.
**Base:** `main` em `6256c0d` (v0.37.0).

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Seis diretores, 21 especialistas (6 novos) e JARVIS no comando | Pedido do fundador | `renderer/company.js`, `renderer/commander.js`, `renderer/agent-core.js` |
| Ordens pelo chat e pela voz ao vivo a qualquer agente | Pedido do fundador | `renderer/company.js` (`parseOrder`), `renderer/app.js`, `renderer/voice-tools.js` |
| Ficha da empresa, manual do canal e teto mensal | Contexto comum e gasto sob controle | `company-store.js`, `mnemonic-store.js`, `about-store.js`, `main.js` |
| Fila de missões e aviso de ideia fraca | Dar várias ordens e não gastar à toa | `agent-core-store.js`, `renderer/commander.js` |
| Nova área dos agentes | Pedido do fundador | `renderer/hq.js`, `renderer/hq.css` |

`renderer/hq.js` substitui `agent-core-ui.js`, `commander-ui.js`, `war-room.css` e
`commander.css`. `war-room.js` guarda só identidades e estados.

### Decisões para conhecer

- **Privacidade:** com a Ficha ligada, o texto dela vai para a Anthropic em cada missão. Antes
  ia só o objetivo. Vem desligada. Itens de saúde só chegam à equipe de Performance e itens de
  finanças só à de Negócios. O manual chega ao JARVIS e à equipe de Conteúdo.
- **Buscas:** uma consulta que repete trechos da Ficha ou nomes próprios dela é recusada.
- **Gasto:** sem teto mensal, cada missão pede autorização. Com teto, a ordem do usuário vale
  como autorização, e a missão que não cabe no que resta não começa.
- **Chat:** com o Claude conectado, "Scout: ..." vira uma missão, e não mais uma linha na fila
  do cofre. Sem o Claude, a fila antiga continua valendo. A ponte com o Muse não mudou.
- **Histórico do chat:** entregas de Performance e Negócios aparecem no chat, mas não entram no
  histórico enviado ao cérebro da conversa.
- `company_items`, `company_settings`, `company_spend` e `company_imports` são tabelas novas.
- `~/.config/jarvis/company.json`, fora do repositório, preenche a Ficha uma vez, só acrescentando.

### Limitações

- Testado no Electron em Linux, com respostas simuladas do Claude. Qualidade, tempo e custo
  reais não foram medidos; as estimativas são calculadas.
- Agentes produzem texto, e 11 deles também pesquisam na web. Não editam vídeo, não leem Garmin, agenda nem e-mail.
- Uma missão por vez. A ordem por voz ao vivo não foi testada com voz real.

### O que o ChatGPT precisa revisar

1. `parseOrder` em `renderer/company.js`: frases comuns que virem ordem por engano.
2. `leaks` em `renderer/company.js`: o que uma busca pode revelar.
3. `renderer/hq.css`: identidade visual e desempenho no Mac Intel.

## v0.37.0: briefing personalizado (Claude, 24/12/2026)

**Situação:** na `main` desde 24/12/2026 (`6256c0d`), com autorização do fundador. Falta revisão do ChatGPT.
**Base:** `main` em `76aaf6b` (v0.36.0).

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Abertura, comentários e fechamento conforme hora, treino e projetos | Pedido do fundador | `renderer/briefvoice.js`, `renderer/daybrief.js` |
| Nova ordem, com projetos e agentes | Pedido do fundador | `renderer/daybrief.js`, `renderer/app.js`, `renderer/dashboard-ui.js` |
| Gmail importante, só leitura | Pedido do fundador | `mail-reader.js`, `credentials.js`, `main.js`, `preload.js`, `renderer/index.html` |
| Projetos e treinos em toda conversa | Pedido do fundador | `about-store.js`, `mnemonic-store.js`, `renderer/app.js` |

### Decisões para conhecer

- As frases são fixas e locais, em inglês e português. Nenhum modelo de IA escreve o briefing.
- O Gmail é lido por IMAP com senha de app, em modo `EXAMINE`. O corpo das mensagens nunca
  é pedido, e códigos de verificação no assunto são ocultados. O critério de importante é o
  do Gmail. A senha fica cifrada e não chega à janela.
- `about_me` e `about_imports` são tabelas novas. Nenhuma tabela existente mudou.
- `~/.config/jarvis/about.json`, fora do repositório, só acrescenta projetos e treinos que
  ainda não existem, uma vez por arquivo.
- Projetos e treinos seguem a mesma chave de contexto da memória local (painel Memória).

### Limitações

- Testado no Electron em Linux, com Garmin, clima, notícias e e-mail simulados. O leitor de
  e-mail foi testado contra um servidor simulado, nunca contra o Gmail real.
- Mensagens (WhatsApp, iMessage ou outras) ainda não entram.
- Uma versão anterior aberta depois desta, ao salvar as chaves, remove a conexão do Gmail.
- No briefing falado, remetente e assunto dos e-mails vão para a OpenAI junto com o texto.

### O que o ChatGPT precisa revisar

1. `renderer/briefvoice.js`: tom das frases nos dois idiomas.
2. `mail-reader.js`: leitura das respostas IMAP e o que é ocultado no assunto.
3. `renderer/daybrief.js`: tamanho do texto falado.

## v0.36.0: briefing do dia e lembretes (Claude, 24/12/2026)

**Situação:** na `main` desde 24/12/2026 (`76aaf6b`), com autorização do fundador. Falta revisão do ChatGPT e confirmação do teste no Mac.
**Base:** `main` em `3b5ed11` (v0.35.0).

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Relatório do dia com dados ao vivo | Pedido do fundador | `renderer/daybrief.js`, `renderer/dashboard-ui.js`, `renderer/app.js` |
| Abertura na primeira vez do dia | Pedido do fundador | `renderer/app.js` (`firstUseOfDay`), `renderer/rituals.js` |
| Lembretes salvos com aviso no Mac | Pedido do fundador | `renderer/reminders.js`, `renderer/reminders-ui.js`, `reminder-store.js`, `reminder-scheduler.js`, `mac-notify.js`, `main.js`, `preload.js` |
| Pedidos por texto e voz | Usar sem abrir painéis | `renderer/intents.js`, `renderer/intentbrain.js`, `renderer/voice-tools.js` |
| Aviso do timer pelo processo principal | Nunca aparecia | `renderer/app.js`, `main.js` |

### Decisões para conhecer

- A tabela `reminders` é nova no banco local. Nenhuma tabela existente mudou. Lembrete
  concluído ou cancelado muda de estado e não é apagado.
- O relógio dos lembretes fica no processo principal, com um único temporizador que só
  existe quando há algo marcado.
- O horário é sempre calculado por código local. O modelo de IA só repassa a frase, e a
  resposta sempre mostra a data e a hora entendidas.
- Hora sem "am/pm" usa o próximo horário possível; com data, 1 a 6 vira tarde.
- Leitura de fonte externa ausente aparece como ausente. A nota do cofre só entra no lugar com a data dela.
- No modo de demonstração, só clima e notícias aparecem e são falados.

### Limitações

- O teste foi feito no Electron em Linux, com clima, notícias e avisos simulados. Avisos
  reais do macOS, som, voz, Garmin e notícias reais precisam ser verificados no Mac.
- Com o JARVIS encerrado ou o Mac dormindo, o aviso só sai quando ele volta.
- **Para a troca do Electron:** a partir da versão 42, o macOS recusa avisos de apps sem
  assinatura. `mac-notify.js` já usa o `osascript` nesse caso, ainda sem teste no Mac.
- Falar o briefing usa a voz paga: cerca de US$ 0,02 a 0,03 por vez, valor calculado.

### O que o ChatGPT precisa revisar

1. `renderer/reminders.js`: frases em inglês e português que ainda não são entendidas.
2. `renderer/daybrief.js`: ordem, tamanho e tom do texto falado.
3. `firstUseOfDay`, em `renderer/app.js`: situações em que o briefing não deve se abrir.

## v0.35.0: Claude no comando dos agentes (Claude, 24/12/2026)

**Situação:** na `main` desde 24/12/2026, com autorização do fundador. Falta revisão do ChatGPT e confirmação do teste no Mac.
**Base:** `claude/project-thread-nnxg8r` em `ee0e10f` (v0.34.0).

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Missões comandadas pelo Claude | Pedido do fundador | `renderer/commander.js`, `renderer/commander-ui.js`, `renderer/commander.css`, `renderer/app.js`, `renderer/agent-core-ui.js` |
| Tabela `core_missions` no SQLite local | Guardar plano, entregas e custo | `agent-core-store.js` |
| 16 agentes na sala de comando | Havia duas listas diferentes | `renderer/agent-core.js`, `renderer/war-room.js` |
| Consulta ao Claude com ferramentas e formato JSON | Plano e conferência estruturados | `renderer/brain.js` |

### Decisões para conhecer

- A autorização é única por missão e cobre modelo e limite, que não mudam depois.
- O Claude ocupa o posto do Chief of Staff e não delega tarefas a ele.
- A única ferramenta dos agentes é a busca na web, só de leitura: até duas por tarefa.
  Texto de páginas é tratado como informação, nunca como instrução.
- Notas, memória, Garmin e e-mail não entram nas missões.
- Uma consulta sem resposta pode ter sido cobrada. Ela não é repetida, e seu custo máximo conta no limite.
- Uma missão ou tarefa avulsa por vez. Fechar o app interrompe a missão e guarda o que já foi entregue.

### Limitações

- Nenhum teste usou conta real. Qualidade do trabalho, tempo e custo precisam ser verificados no Mac.
- A estimativa de custo é um cálculo, sem medição de uso real. O limite supõe pelo menos dois bytes de texto por token.
- O pedido por voz ao vivo ainda não abre missões. O Training não lê o Garmin.
- O Claude aprova as entregas; o relatório final ainda deve ser lido por uma pessoa.

### O que o ChatGPT precisa revisar

1. `renderer/commander.js`: cálculo do limite de gasto e o que acontece em cada falha.
2. `PLAYBOOK`, no mesmo arquivo: instruções de cada agente.
3. `agent-core-store.js`: estados da missão e bloqueio de execuções simultâneas.

## v0.34.0: voz que age, com notícias (Claude, 24/12/2026)

**Situação:** na `main` desde 24/12/2026, com autorização do fundador. Falta revisão do ChatGPT e confirmação do teste no Mac.
**Base:** `main` em `00bbfb5` (v0.33.1).

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Ferramentas na voz em tempo real | A voz conversava sem saber o resultado das ações | `renderer/voice-tools.js`, `renderer/realtime.js`, `renderer/app.js` |
| Resumo e explicação antes do link | Pedido do fundador | `renderer/news-story.js`, `renderer/app.js`, `renderer/dashboard-ui.js`, `renderer/styles.css` |
| Inglês por padrão, português a pedido | Pedido do fundador | `renderer/personality.js`, `renderer/brain.js`, `renderer/identity.js`, `renderer/app.js` |
| Perfis de voz feminina | Fase 3 do planejamento | `renderer/voice.js`, `renderer/personality.js`, `system-voice.js`, `renderer/index.html` |
| Custo da voz no medidor | O gasto de voz não aparecia | `renderer/realtime.js`, `renderer/app.js` |

### Decisões para conhecer

- O app também age pela transcrição do que é dito. `createLedger` impede que o mesmo
  pedido rode duas vezes quando chega pela transcrição e por uma ferramenta.
- Depois de ler páginas da web, a voz não pode agir no Mac nem pesquisar de novo sem
  uma nova fala do usuário. Texto de site é tratado como dado, nunca como instrução.
- São no máximo cinco rodadas de ferramentas por fala, para evitar gasto em ciclo.

### Limitações

- Nenhum teste usou contas reais. As ferramentas foram verificadas com um canal
  simulado, e as telas, com notícias e respostas simuladas no Electron em Linux.
- Qualidade e sotaque das vozes, tempo de resposta e leitura de matérias reais
  precisam ser verificados no Mac. Os links da CNN passam pelo Google Notícias e
  podem não abrir para leitura; nesse caso o app usa outras reportagens ou só o título.
- Uma explicação custa cerca de US$ 0,02 com o Claude Sonnet 5.6. O valor aparece na tela.

### O que o ChatGPT precisa revisar

1. `renderer/realtime.js`: quando pedir nova fala depois de uma ferramenta, com interrupções.
2. `renderer/voice-tools.js`: descrições das ferramentas e validação dos argumentos.
3. `renderer/personality.js`: frases que contam como pedido de troca de idioma.

## v0.33.1: correções (Claude, 24/12/2026)

**Situação:** na `main` desde 24/12/2026 (`00bbfb5`), com autorização do fundador. Sem revisão do ChatGPT até agora.
**Base:** `main` em `29795c5` (v0.33.0).

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Cópia diária e exportação do SQLite | Os dados existiam só em um arquivo | `memory-backup.js`, `mnemonic-store.js`, `main.js`, `preload.js`, `renderer/mnemosyne-ui.js` |
| Leitura de respostas pela Realtime API | Modelos atuais desligados em 6/1/2027 | `renderer/readaloud.js`, `renderer/voice.js`, `renderer/app.js`, `renderer/index.html` |
| Leitura completa do cofre | Parava em 200 notas sem avisar | `vault-read.js`, `main.js`, `renderer/secondbrain.js`, `renderer/app.js` |
| Espaço para o raciocínio do Claude e aviso de recusa | Respostas vazias ou cortadas | `renderer/brain.js`, `renderer/agent-core.js`, `renderer/agent-core-ui.js` |
| Preços e Haiku 5.5 | Tabela desatualizada | `renderer/intelligence.js`, `renderer/brain.js` |
| Nome do perfil local | O app dizia "User" | `renderer/username.js`, `local-profile.js` e textos |
| Testes automáticos e dependências fixadas | Processo de colaboração | `.github/workflows/test.yml`, `package.json`, `package-lock.json` |

### Limitações

- Nenhum teste usou contas reais. A voz nova foi verificada só com um servidor
  simulado: qualidade, fidelidade da leitura e tempo de espera precisam ser ouvidos no Mac.
- O áudio só começa quando o trecho inteiro chega, como antes.
- As cópias ficam no mesmo Mac. A exportação é manual, e a restauração segue o `README.md`.
- O limite de saída do Claude subiu em 3.072 tokens. O raciocínio é cobrado como
  saída: no Sonnet 5.6, o acréscimo máximo é de cerca de US$ 0,03 por mensagem.
- Itens excluídos da memória continuam nas cópias antigas até elas serem substituídas.

### O que o ChatGPT precisa revisar

1. `renderer/readaloud.js`: formato da sessão, eventos e regra que rejeita leitura infiel.
2. `memory-backup.js`: ordem entre cópia, verificação e remoção das antigas.
3. `renderer/username.js`: a linha que explica o nome aos modelos.
