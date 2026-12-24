# Passagem de trabalho

Só informações técnicas próprias para um repositório público. A entrega mais recente fica no topo.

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
