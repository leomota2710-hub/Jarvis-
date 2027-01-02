# Uso e configuração local

Como configurar o JARVIS no Mac. O que está aprovado para uso hoje está no [HANDOFF](../HANDOFF.md). Nada daqui vai para o repositório.

## Arquivos privados em `~/.config/jarvis/`

### `profile.json`

Todos os campos são opcionais.

| Campo | Para que serve |
| --- | --- |
| `userName` | Como o JARVIS chama você com o tratamento formal desligado. Sem ele, o primeiro nome da conta do macOS |
| `weather` | `name`, `latitude`, `longitude` e `timeZone` (IANA) |
| `scheduledJobs` | Lista de `id`, `label`, `time` (HH:MM) e `days` (`null` para todo dia, ou números de 0 a 6). Só mostra a agenda: não agenda nada |
| `legacyGoals` | Nomes para o planejamento local de projetos |
| `memoryRemote` | Endereço HTTPS ou SSH do seu repositório privado `jarvis-memory` ([MEMORY-BRIDGE](../MEMORY-BRIDGE.md)) |
| `cortexRemote`, `cortexPath` | Cofre técnico ([CORTEX](../CORTEX.md)) |

Chaves de API não vão neste arquivo: são guardadas cifradas pelo app.

### `about.json`

Projetos e treinos que você também pode digitar em Projects:

```json
{"projects": [{"title": "...", "next": "...", "due": "AAAA-MM-DD"}], "training": ["..."], "notes": ["..."]}
```

O arquivo só acrescenta o que falta; não altera nem apaga. O mesmo conteúdo é lido uma vez. Esses dados acompanham perguntas ao provedor de IA escolhido.

## Gmail no briefing

Desligado até você conectar em Settings com uma senha de app do Google. O JARVIS abre a caixa só para leitura e busca remetente, assunto e data dos e-mails importantes não lidos, nunca o corpo. A senha fica cifrada. Quando o briefing é falado, remetentes e assuntos vão para a OpenAI junto com o texto, conforme as permissões de compartilhamento em Settings.

## Voz

A Cedar é a única voz falada. Sem Cedar disponível ou sem orçamento, a resposta fica escrita.

## Memória local: cópias, exportação e recuperação

A memória aprovada, os objetivos, as reflexões, os lembretes e as tarefas dos agentes ficam em `~/Library/Application Support/jarvis/mnemosyne/memory-v1.sqlite`.

- **Cópias diárias:** conferidas e cifradas pelo sistema, no máximo 14. Sem cifragem disponível, a cópia falha em vez de sair aberta. Elas só abrem neste Mac e nesta conta.
- **Memory → Exportar memória:** gera um JSON **sem criptografia**. Guarde em local privado, fora do Mac e nunca em um repositório público.
- **Memory → Preparar cópia para recuperação:** decifra uma cópia escolhida para um arquivo SQLite **novo e sem criptografia**. A memória em uso não muda.
- **Restaurar por cima da memória em uso não está implementado.** Feche o JARVIS, guarde o banco atual e peça orientação antes de trocar: voltar a um estado antigo traz de volta também o histórico antigo dos agentes.
- Cópias antigas em texto aberto, o banco em uso, o cofre do Obsidian e as exportações não são cifrados por esse mecanismo. Uma queda no meio de uma cópia pode deixar um SQLite temporário aberto.

## Diagnóstico

Settings → System Diagnostics mostra medidas locais: CPU e memória do app, aceleração gráfica, presença das chaves (não é um teste da API), estado das cópias e da fila.
