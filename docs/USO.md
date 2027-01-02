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

## Chaves de API e limites de gasto

Orçamento aprovado para o JARVIS: **OpenAI US$ 15, Anthropic US$ 15 e Google US$ 5 por mês** (US$ 35, sem imposto e câmbio). As fontes, as datas e o que não foi confirmado estão em [notas/security-e0.md](../notas/security-e0.md). As telas dos provedores mudam: se a sua for diferente, não adivinhe, anote e pergunte.

Os tetos do app (Agentes → Ficha → "Teto por mês" e "Teto por dia" → Salvar tetos) são um só para todos os provedores. Eles são estimativas e não substituem os limites abaixo. Aumentar um teto exige o seu sim na pergunta do Mac. A chave da Meta, se usada, fica fora do orçamento de US$ 35.

### Quatro coisas diferentes

| O quê | Para o gasto? |
| --- | --- |
| Limite rígido | Sim, mas pode haver atraso e o gasto passar um pouco |
| Alerta por e-mail | Não. Só avisa |
| Recarga automática | Não. Compra mais crédito sozinha. **Deixe desligada** |
| Atraso de contabilização | O uso pode aparecer depois, e continua sendo cobrado |

### Configurar cada conta

Use em cada uma um projeto ou workspace só do JARVIS, com uma chave só dele. Não use chave administrativa no app. Não compre créditos só para configurar.

**OpenAI (US$ 15)**
1. Crie o projeto JARVIS e uma chave dentro dele, restrita ao que o app usa.
2. No limite mensal do projeto, ponha US$ 15 e ligue **Enforce a hard limit**. Sem isso é só alerta.
3. Se a tela oferecer limite por chave, ponha também US$ 15 (**Set hard limit**). Toda chave nova precisa dele outra vez.
4. No faturamento pré-pago, desligue a recarga automática (auto-reload), que pode vir ligada.
5. A aplicação do limite não é instantânea.

**Anthropic (US$ 15)**
1. Em [settings/workspaces](https://platform.claude.com/settings/workspaces), crie o workspace JARVIS (exige ser administrador da organização).
2. Em [keys](https://platform.claude.com/keys/api-keys), crie uma chave só desse workspace.
3. Em [spend limits](https://platform.claude.com/spending/spend-limits), em "Workspace limits", escolha JARVIS e ponha US$ 15. Não conte com limite no workspace padrão.
4. Não configure "auto-reload" no faturamento. Se já estiver ligado, desligue em "Manage auto-reload".
5. Ao atingir, os pedidos são recusados.

**Google (US$ 5)**
1. Crie um projeto só do JARVIS e uma chave dele no AI Studio, restrita à Generative Language API.
2. No AI Studio, em Spend → Monthly spend cap → Edit spend cap, ponha US$ 5 no projeto. O limite é do projeto, não da chave. Se não aceitar US$ 5, anote.
3. Deixe a recarga automática desligada.
4. Esse limite é experimental e tem atraso de cerca de 10 minutos. Um alerta de orçamento comum do Google Cloud não bloqueia nada.

### Onde as chaves ficam

Você cola a chave em Settings. O app a guarda cifrada pelo chaveiro do macOS em `~/Library/Application Support/jarvis/credentials.v1.enc`, e não a devolve para a janela. Sem cifragem disponível, não salva. Nunca coloque uma chave em arquivo do repositório, nota, conversa com IA, e-mail ou captura de tela.

### Trocar uma chave (rotação)

1. Crie a chave nova no mesmo projeto ou workspace e, na OpenAI, reaplique o limite da chave.
2. Cole em Settings e salve.
3. Confirme com um uso normal (é pago, uma fração pequena).
4. Só então apague a antiga no provedor.

### Suspeita de vazamento ou gasto estranho

1. No app, ponha os dois tetos em **0** e salve. Depois feche o app. Isso para o app, **não** para quem tiver a chave.
2. **Revogue a chave no provedor.** É o único passo que para um terceiro.
   - OpenAI: em API Keys, apague a chave pela lixeira.
   - Anthropic: em [keys](https://platform.claude.com/keys/api-keys), menu da chave → **Delete** (definitivo) ou **Disable** (dá para reativar; não reative uma chave vazada).
   - Google: Cloud Console → APIs & Services → Credentials → a chave → Delete API key. Confira o estado DELETED.
3. Olhe o uso no painel do provedor no mesmo dia e nos seguintes: cobrança já feita ou atrasada continua valendo, e nenhum provedor confirma que a revogação é instantânea.
4. Crie uma chave nova, aplique o limite e só então volte os tetos.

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
