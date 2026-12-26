# JARVIS: visão e arquitetura

Assistente pessoal de inteligência artificial para Mac. Este repositório é público:
contém só código e documentação técnica. Memória, credenciais e dados pessoais
ficam no Mac do fundador e em um repositório privado separado.

## Objetivo: Executive Intelligence

A medida de sucesso do JARVIS é o resultado que ele gera para o fundador. O sistema usa decisões aprovadas para priorizar, planeja ações, avalia entregas, identifica o que pode melhorar e propõe aprendizado sob supervisão. Testes automatizados são necessários, mas não medem sozinhos inteligência ou utilidade. O plano estratégico aprovado está em [EXECUTIVE-INTELLIGENCE.md](EXECUTIVE-INTELLIGENCE.md).

## Princípios

1. Implementado não é o mesmo que comprovado. Só o teste no Mac real confirma
   provedores, voz, Garmin, sincronização e desempenho.
2. Nenhuma atualização apaga, substitui ou reinicia a memória.
3. O teto mensal da Ficha é a aprovação do fundador para o gasto com IA que cabe nele. Gasto acima do teto, envio para fora e ações irreversíveis exigem aprovação explícita.
4. O MacBook Pro Intel atual é a referência de desempenho.
5. Medir a utilidade real antes de aumentar o número de agentes ou a autonomia; manter resultados com evidência, distinção entre dado ausente e zero, e aprovação humana para mudanças de decisões e permissões.

## Arquitetura

| Camada | Arquivos | Papel |
| --- | --- | --- |
| Processo principal (Electron) | `main.js`, `preload.js` | Janela, permissões e canais entre a interface e o sistema |
| Interface | `renderer/app.js`, `renderer/index.html` | Chat, painéis e orquestração |
| Aparência | `renderer/styles.css` (cores em variáveis), `renderer/command-center.css`, `renderer/space.js`, `renderer/awaken.js`, `renderer/horizon.js`, `renderer/neural-void.js` | Paleta, tela inicial, abertura do dia e núcleo do JARVIS. Dourado (`--gold`) só para o JARVIS |
| Health e Legacy | `renderer/garmin.js`, `renderer/healthcharts.js`, `renderer/health-ui.js`, `renderer/strategy-ui.js` | Leituras da Garmin, gráficos e metas |
| Editor de vídeo | `video/` (ver o `README.md` de lá), `renderer/video-editor.js` | Da gravação e do roteiro ao Reel pronto, tudo neste Mac |
| Provedores de IA | `renderer/brain.js`, `renderer/intelligence.js` | Modelos, roteamento, contexto e custos |
| Personalidade | `renderer/personality.js`, `renderer/username.js` | Tom, idioma e nome do usuário |
| Entender pedidos | `renderer/intents.js`, `renderer/understand.js`, `renderer/intentbrain.js` | Comandos fixos, leitura local e leitura pelo sentido, com ações validadas |
| Agentes | `renderer/company.js`, `renderer/commander.js`, `renderer/agent-core.js`, `renderer/hq.js`, `company-store.js`, `renderer/reference.js` | Empresa de agentes, missões, ordens pelo chat, Ficha com o contexto do negócio, teto mensal e leitura de vídeos de referência |
| Briefing e lembretes | `renderer/daybrief.js`, `renderer/reminders.js`, `reminder-store.js`, `reminder-scheduler.js`, `mac-notify.js` | Relatório do dia, pedidos com horário e avisos no Mac |
| Voz | `renderer/realtime.js`, `renderer/voice.js`, `renderer/readaloud.js`, `renderer/bargein.js` | Conversa ao vivo, transcrição, leitura de respostas e interrupção |
| Memória local | `mnemonic-store.js`, `memory-backup.js`, `memory-sealed.js`, `strategy-store.js`, `agent-core-store.js` | SQLite: memórias aprovadas, objetivos, reflexões, tarefas e lembretes |
| Cofre Obsidian | `vault-read.js`, `vaultappend.js`, `sync.js` | Leitura, escrita só por acréscimo e sincronização privada |
| Credenciais | `credentials.js` | Chaves cifradas pelo sistema operacional |
| Ações no Mac | `hands.js` | Ações restritas, com aprovação |

## Nomes que confundem

No código, **Muse** é a IA da Meta: um modelo de chat e o destino da ponte de
tarefas. Não é o Claude, embora o Claude também seja chamado de MUSE na equipe.
Tarefas enviadas "para o Muse" no app não chegam ao Claude.

## Regras de trabalho

- `main` é a única fonte de produção. Mudanças chegam por branch temporária e pull request.
- Nada entra na `main` sem testes aprovados, revisão independente e autorização do fundador.
- Antes de começar, leia "Onde estamos" em `HANDOFF.md` e os pull requests abertos. Ao terminar, atualize-o junto com `CHANGELOG.md`.
