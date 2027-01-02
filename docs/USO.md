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

Fontes, datas e o que não foi confirmado: [notas/security-e0.md](../notas/security-e0.md). As telas dos provedores mudam: se a sua for diferente, não adivinhe, anote e pergunte.

### O que vale hoje e o que é só plano

Orçamento **aprovado**, em US$, sem imposto e câmbio: OpenAI 15, Anthropic 15 e Google 5 por mês (35 no total), e 3 por dia no total. **Aprovado não quer dizer ativo.**

| Proteção | Hoje |
| --- | --- |
| Teto do app por mês e por dia (Agentes → Ficha → Salvar tetos) | Existe. É um só, somando todos os provedores, e vale o valor que estiver salvo. Confira o seu |
| Teto em zero | Bloqueia o uso pago pelo app |
| Acima de um teto positivo | O app pergunta, e com o seu sim **passa**. Não é parada rígida |
| Aumentar um teto | Pede o seu sim na pergunta do Mac |
| Tetos por provedor, total que nenhum sim ultrapassa, extra de US$ 1 por dia, troca automática entre OpenAI e Anthropic, reserva para voz, botão de parada | **Planejados. Não existem** |
| Limites dentro das contas dos provedores | Só existem depois que você configurar |

Os valores do app são estimativas, não a fatura. Só OpenAI, Anthropic e Google estão no orçamento. Não ative uso pago em outro provedor (a Meta, por exemplo) sem decidir isso antes e sem preço conhecido.

### Quatro coisas diferentes

| O quê | Para o gasto? |
| --- | --- |
| Limite que bloqueia | Recusa pedidos novos, mas com atraso: pode passar |
| Alerta ou orçamento com aviso | Não. Só avisa |
| Recarga automática | Não. Compra mais crédito sozinha. **Deixe desligada** |
| Atraso de contabilização | O uso pode aparecer depois, e continua sendo cobrado |

### Configurar cada conta

Regras para as três: um projeto ou workspace só do JARVIS, uma chave só dele com o mínimo de acesso, nunca chave administrativa. **Não compre crédito sem ter decidido isso.** Se o limite não existir na tela ou não aceitar o valor, **não ligue o uso pago** desse provedor, não aceite o limite padrão maior e anote.

**OpenAI (US$ 15)** — [limites](https://developers.openai.com/api/docs/guides/spend-limits), [projetos e chaves](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)
1. Crie o projeto JARVIS e uma chave dentro dele, restrita ao que o app usa.
2. No limite mensal do projeto, ponha US$ 15 e ligue **Enforce a hard limit**. Sem isso é só alerta.
3. Se houver limite por chave, ponha também US$ 15 (**Set hard limit**). Toda chave nova precisa dele outra vez.
4. No pré-pago, [desligue a recarga automática](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing), que pode vir ligada. O teto de recarga não conta compras manuais e não é limite de uso. O saldo pode ficar negativo por causa do atraso.

**Anthropic (US$ 15)** — [workspaces](https://platform.claude.com/docs/en/manage-claude/workspaces), [limites](https://platform.claude.com/docs/en/api/rate-limits)
1. Em [settings/workspaces](https://platform.claude.com/settings/workspaces), crie o workspace JARVIS (exige ser administrador da organização).
2. Em [keys](https://platform.claude.com/keys/api-keys), crie uma chave só desse workspace.
3. Em [spend limits](https://platform.claude.com/spending/spend-limits), em "Workspace limits", escolha JARVIS e ponha US$ 15. Não conte com limite no workspace padrão.
4. Não configure recarga automática. Se já estiver ligada, desligue em "Manage auto-reload" ([pagamento](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-claude-api-usage)).

**Google (US$ 5)** — [cobrança](https://aistudio.google.com/docs/billing), [chaves](https://aistudio.google.com/docs/api-key)
1. Crie um projeto só do JARVIS e, no AI Studio, uma chave do tipo **auth key** desse projeto, restrita à Generative Language API.
2. No AI Studio, em Spend → Monthly spend cap → Edit spend cap, ponha US$ 5 no projeto. O limite é do projeto, não da chave.
3. Deixe a recarga automática desligada.
4. Não confunda três coisas: o teto do nível da conta (US$ 250 no Tier 1, grande demais para proteger você), o limite do projeto (experimental, atraso de cerca de 10 minutos) e o alerta de orçamento comum, que não bloqueia. O [spend cap do Cloud Billing](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) deixa pedidos em andamento terminarem e cobra o excedente.

### Onde as chaves ficam

Você cola a chave em Settings. O app a guarda cifrada pelo chaveiro do macOS em `~/Library/Application Support/jarvis/credentials.v1.enc`, e não a devolve para a janela. Sem cifragem disponível, não salva. Nunca coloque uma chave em arquivo do repositório, nota, conversa com IA, e-mail ou captura de tela. Settings substitui uma chave salva; quem a invalida é o provedor.

### Onde revogar e conferir

| Provedor | Chaves | Limites e uso |
| --- | --- | --- |
| OpenAI | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | [platform.openai.com/usage](https://platform.openai.com/usage) |
| Anthropic | [platform.claude.com/keys/api-keys](https://platform.claude.com/keys/api-keys) | [spend limits](https://platform.claude.com/spending/spend-limits); o uso, no menu do Console |
| Google | [console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials) | [aistudio.google.com/spend](https://aistudio.google.com/spend) e o relatório de cobrança |

Os endereços dos painéis da OpenAI e do Google não foram abertos por quem escreveu: se não funcionarem, entre pelo painel e siga o menu.

### Suspeita de vazamento ou gasto estranho

1. **Revogue a chave no provedor, já.** Não espere conseguir abrir o app. É o único passo que para um terceiro.
   - OpenAI: apague a chave pela lixeira.
   - Anthropic: menu da chave → **Delete** (definitivo) ou **Disable** (dá para reativar; não reative chave vazada).
   - Google: a chave → Delete API key. A exclusão leva um tempo não definido; confira o estado DELETED.
2. Junto ou logo depois: no app, ponha os dois tetos em **0**, confirme que salvou e feche o app.
3. **Não teste nem reutilize** a chave suspeita.
4. Olhe uso, saldo e limites nesse dia e nos seguintes e investigue cobranças estranhas; se precisar, fale com o suporte do provedor. Revogar pode não parar na hora e não cancela o que já foi gasto.
5. Só depois crie a chave nova, aplique o limite, salve no app e volte os tetos.

### Trocar uma chave sem suspeita (rotação)

1. Crie a chave nova no mesmo projeto ou workspace e, na OpenAI, reaplique o limite da chave.
2. Cole em Settings e salve.
3. Confirme no próximo uso que você já ia fazer. Um teste à parte é pago: só com o custo estimado antes e o seu sim.
4. Confirmado, apague a chave antiga logo em seguida.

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
