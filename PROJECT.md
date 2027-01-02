# JARVIS: visão e arquitetura

Assistente pessoal de inteligência artificial para Mac. Este repositório é público:
contém só código e documentação técnica. Memória, credenciais e dados pessoais
ficam no Mac do fundador e em um repositório privado separado.

A única linha de integração é `main`; a versão efetivamente usada e os limites de teste estão em [HANDOFF.md](HANDOFF.md). Veja [docs/REPOSITORY.md](docs/REPOSITORY.md) para a navegação de código e política de branches. O mapa descreve os módulos existentes, sem propor mover arquivos durante a estabilização.

## Princípios

1. Implementado não é o mesmo que comprovado. Só o teste no Mac real confirma
   provedores, voz, Garmin, sincronização e desempenho.
2. Nenhuma atualização apaga, substitui ou reinicia a memória.
3. O teto mensal da Ficha é a aprovação do fundador para o gasto com IA que cabe nele. Gasto acima do teto, envio para fora e ações irreversíveis exigem aprovação explícita.
4. O MacBook Pro Intel atual é a referência de desempenho.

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
| Cortex e Sentinel | `cortex/`, `sentinel/` | Porta única da memória, decisões e avisos por regras fixas (`CORTEX.md`, `DECISIONS.md`, `SENTINEL.md`) |
| Revisão executiva e notas | `executive/`, `notes/` | Histórico de memórias, lixeira, revisão semanal e notas fora da janela (`EXECUTIVE-REVIEW.md`, `PERSONAL-NOTES.md`) |
| Testes por agente | `evaluation/` | Casos, regras e relatório (`AGENT-EVALUATION.md`) |
| Memória local | `mnemonic-store.js`, `memory-backup.js`, `memory-sealed.js`, `strategy-store.js`, `agent-core-store.js` | SQLite: memórias aprovadas, objetivos, reflexões, tarefas e lembretes |
| Cofre Obsidian | `vault-read.js`, `vaultappend.js`, `sync.js` | Leitura, escrita só por acréscimo e sincronização privada |
| Proteção e provedores | `guard/`, `provider-ops.js`, `main.js`, `preload.js` | Orçamento, reservas, chamadas e fronteira entre processo principal e interface; consultar contratos antes de alterar |
| Credenciais | `credentials.js`, `credential-migrate.js` | Chaves cifradas pelo sistema operacional e migração |
| Integrações e apoio | `mail-reader.js`, `spotify.js`, `voice-log.js`, `system-voice.js`, `local-profile.js`, `about-store.js`, `figure-file.js`, `quiet.js`, `single-instance.js`, `slow-start.js`, `diagnostics.js` | Gmail só leitura, Spotify, perfil local e comportamento da janela |
| Ações no Mac | `hands.js` | Ações restritas, com aprovação |
| Engenharia | `scripts/`, `test/`, `.github/`, `build/` | Inicialização, versionamento, testes, CI e configuração do build |

## Nomes que confundem

No código, **Muse** é a IA da Meta: um modelo de chat e o destino da ponte de
tarefas. Não é o Claude, embora o Claude também seja chamado de MUSE na equipe.
Tarefas enviadas "para o Muse" no app não chegam ao Claude.

## Regras de trabalho

Estão em [AGENTS.md](AGENTS.md), iguais para o Claude e o ChatGPT. O estado atual está em [HANDOFF.md](HANDOFF.md).
