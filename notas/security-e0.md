# Security Foundation v0.51.3: E0 (proteções nos provedores e preços)

Regras lidas em: `6ae828a0e5dff2c0ac6fa95fe76bd2005ee4c992`

**Quem:** Claude. **Base:** `6ae828a`. Só documentação.

## O que muda e por quê

`docs/USO.md` ganha o procedimento de limites, guarda, troca e revogação de chaves. Esta nota guarda as fontes.

## O que não muda

Código, versão, tetos do app, contas dos provedores. Nenhuma chave foi lida ou pedida, e nada pago foi executado.

## Arquivos

`docs/USO.md` e esta nota.

## Quem conferiu

- **Anthropic:** Claude, em 02/01/2027, nas páginas oficiais abaixo.
- **OpenAI e Google:** ChatGPT/Codex, em 02/01/2027, no [parecer publicado no cofre privado](https://github.com/leomota2710-hub/jarvis-cortex/pull/13#issuecomment-8296154001). O Claude reaproveitou e não abriu essas páginas (o ambiente dele não as alcança). Não é revisão independente desses itens.

## Anthropic (conferido pelo Claude)

Fontes: [R](https://platform.claude.com/docs/en/api/rate-limits), [W](https://platform.claude.com/docs/en/manage-claude/workspaces), [K](https://platform.claude.com/docs/en/manage-claude/api-keys), [P](https://platform.claude.com/docs/en/about-claude/pricing), [pagamento](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-claude-api-usage), [boas práticas](https://support.claude.com/en/articles/9767949-api-key-best-practices-keeping-your-keys-safe-and-secure).

| # | Resposta | Trecho e fonte |
| --- | --- | --- |
| 1 | Limite mensal da organização e de cada workspace. Por chave: não confirmado | "Next to your organization's Monthly spend limit, click Adjust limit or Set limit" (W; lido por resumo, confirmar na tela). Workspace padrão: "might not count or stop some usage in that workspace" (W) |
| 2 | Bloqueia. Limite do cliente: HTTP 400. Teto do nível da conta: HTTP 429. E-mail de alerta só para organizações faturadas diretamente | "You have reached your specified API usage limits"; "enforced_spend_limit_reached" (R); "you can also set up email alerts" (W, por resumo) |
| 3 | Atraso e possibilidade de passar: não confirmado. Pedido interrompido pelo cliente pode ser cobrado | "that request is still charged" (pagamento) |
| 4 | Pré-pago, mínimo US$ 5; recarga automática é opcional e se desliga em "Manage auto-reload"; estado inicial e teto da recarga: não confirmados; créditos vencem em 1 ano, sem reembolso | "The minimum purchase is $5 USD." (P); "Credits expire one year from the purchase date" (pagamento) |
| 5 | Sim: workspace próprio e chave presa a ele | "works only in that workspace" (K) |
| 6 | Disable (reversível) ou Delete (definitivo). Instantâneo ou não: não confirmado. Chave vazada em repositório público do GitHub é desativada automaticamente | "Delete is permanent" (K); "automatically deactivates the exposed API key" (boas práticas) |
| 7 | 00:00 UTC do dia 1 (texto sobre o teto da organização; para o de workspace, não há frase própria) | "00:00 UTC on the first day of the next month" (R) |

## OpenAI e Google (conferido pelo ChatGPT/Codex)

| # | OpenAI | Google |
| --- | --- | --- |
| 1 | "organization, projects, and API keys" ([spend limits](https://developers.openai.com/api/docs/guides/spend-limits)) | Por nível da conta e por projeto, "project levels" ([billing](https://aistudio.google.com/docs/billing#spend-caps)); spend cap no Cloud Billing ([doc](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps)) |
| 2 | Alerta não bloqueia; ligar "Enforce a hard limit"; depois, 429 ([projetos](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)) | Cap pausa o serviço ("service is paused"); alerta comum de orçamento não ([billing](https://aistudio.google.com/docs/billing#tier-spend-caps)) |
| 3 | "Enforcement is not instantaneous"; prazo não confirmado | "10 minute latency period"; excesso é cobrado |
| 4 | "minimum purchase is $5"; auto-reload ligado por padrão na configuração inicial; "A recharge limit is not an API usage limit" ([pré-pago](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing)) | Prepay ou postpay; auto-reload opcional com "Monthly Auto-Charge Limit" |
| 5 | Sim: "Each project has its own API keys" | Sim: chave presa a um projeto; a chave não tem faturamento próprio ([chaves](https://aistudio.google.com/docs/api-key)) |
| 6 | "deleted keys cannot be used" ([chaves](https://help.openai.com/en/articles/4936850-where-do-i-find-my-openai-api-key)); prazo e pedidos em andamento: não confirmado | Estado DELETED ([chaves](https://docs.cloud.google.com/api-keys/docs/create-manage-api-keys)); "late-reported usage" continua cobrado; prazo não confirmado |
| 7 | "start of each calendar month"; painel em UTC; fuso do bloqueio não confirmado | Dia 1; AI Studio sem fuso confirmado; budgets do Cloud Billing em "US and Canadian Pacific Time" |

## Preços oficiais, US$ por 1 milhão de tokens (02/01/2027)

Anthropic: Claude ([P](https://platform.claude.com/docs/en/about-claude/pricing)). OpenAI e Google: ChatGPT/Codex ([OpenAI](https://developers.openai.com/api/docs/pricing), "Prices per 1M tokens"; [transcrição](https://developers.openai.com/api/docs/models/gpt-transcribe); [Google](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite), "$0.30 (text / image / video / audio)").

| Modelo | Entrada | Saída | Observação |
| --- | --- | --- | --- |
| claude-haiku-5-5, até 100 mil | 0,10 | 0,50 | cache: escrita 0,125 (5 min) ou 0,20 (1 h), leitura 0,01 |
| claude-haiku-5-5, acima de 100 mil | 0,50 | 2,50 | cache: 0,625 / 1,00 / 0,05 |
| claude-sonnet-5-6 | 2,00 | 10,00 | cache: 2,50 / 4,00 / 0,10 |
| claude-opus-5-6 | 4,00 | 20,00 | cache: 5,00 / 8,00 / 0,20; modo rápido 8 / 40 |
| gpt-6-luna | 0,10 (0,20) | 0,50 (0,75) | entre parênteses: acima de 272 mil de entrada |
| gpt-6.1-terra | 1,00 (2,00) | 5,00 (7,50) | idem |
| gpt-6.2-sol | 2,00 (4,00) | 10,00 (15,00) | idem |
| gemini-3.5-flash-lite | 0,30 | 2,50 | saída inclui o raciocínio; cache 0,03 |
| gpt-realtime-2.1-mini (Cedar) | áudio 10, texto 0,60 | áudio 20, texto 2,40 | |
| gpt-realtime-2.1 (voz ao vivo, pausada) | áudio 32, texto 4 | áudio 64, texto 24 | |
| gpt-transcribe | US$ 0,0045 por minuto de áudio | | |

Extras Anthropic: `inference_geo: us` custa 1,1×; busca na web US$ 10 por mil. Há tarifas de cache, Fast e outros serviços na OpenAI: estes preços são só os do serviço padrão.

## Lacunas

- Nada foi visto dentro das contas: nomes de menu, se o Google aceita US$ 5 e que opções existem para esta conta.
- Disponibilidade dos modelos e cobrança real não foram testadas.
- Anthropic: atraso do limite, limite por chave, teto e estado inicial da recarga.
- OpenAI e Google: fuso do bloqueio e instante em que a revogação vale.
- A proposta de reserva para voz e transcrição está no cofre privado e espera a decisão do Leonardo.

## Provas

- **Executado por mim:** sobre `6ae828a` com estes dois arquivos, no Linux: `npm test` 734/734, nenhum pulado; `xvfb-run -a npm run test:app` 15/15; `node scripts/version.js check` com v0.51.2.4 em todos os arquivos.
- **Só lido:** as páginas citadas e o código (`credentials.js`, Settings, Ficha).
- **Não rodou:** nada pago, nada no Mac, nada em conta de provedor.
- **Só o Mac prova:** que as telas descritas em Agentes → Ficha e Settings batem com o app dele.

## Riscos e como voltar atrás

Só texto; reverter o commit. O risco é um menu de provedor ter mudado.

## Para o revisor

Conferir: as sete perguntas por provedor, os preços, nenhum limite chamado de rígido sem fonte, e o procedimento de troca e revogação.
