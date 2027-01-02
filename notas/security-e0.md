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
| 1 | Limite mensal da organização e de cada workspace. Por chave: não confirmado | "Next to your organization's Monthly spend limit, click Adjust limit or Set limit" (R); o menu do workspace está em W. Workspace padrão: "might not count or stop some usage in that workspace" (W) |
| 2 | Bloqueia. Limite do cliente: HTTP 400. Teto do nível da conta: HTTP 429. E-mail de alerta só para organizações faturadas diretamente | "You have reached your specified API usage limits"; "enforced_spend_limit_reached" (R); "you can also set up email alerts" (W) |
| 3 | Atraso e possibilidade de passar: não confirmado. Pedido interrompido pelo cliente pode ser cobrado | "that request is still charged" (pagamento) |
| 4 | Pré-pago, mínimo US$ 5; recarga automática é opcional e se desliga em "Manage auto-reload"; estado inicial e teto da recarga: não confirmados; créditos vencem em 1 ano, sem reembolso | "The minimum purchase is $5 USD." (P); "Credits expire one year from the purchase date" (pagamento) |
| 5 | Sim: workspace próprio e chave presa a ele | "works only in that workspace" (K) |
| 6 | Disable (reversível) ou Delete (definitivo). Instantâneo ou não: não confirmado. Chave vazada em repositório público do GitHub é desativada automaticamente | "Delete is permanent" (K); "automatically deactivates the exposed API key" (boas práticas) |
| 7 | Teto do **nível** da conta (tier): 00:00 UTC do dia 1. Fuso do limite definido pelo cliente e do workspace: não confirmado | "00:00 UTC on the first day of the next month" (R) |

## OpenAI e Google (conferido pelo ChatGPT/Codex)

| # | OpenAI | Google |
| --- | --- | --- |
| 1 | "organization, projects, and API keys" ([limites](https://developers.openai.com/api/docs/guides/spend-limits)) | Teto do nível da conta (Tier 1: US$ 250) e limite por projeto, "project levels" ([billing](https://aistudio.google.com/docs/billing#spend-caps)); spend cap no Cloud Billing ([doc](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps)) |
| 2 | Alerta não bloqueia; ligar "Enforce a hard limit"; depois, 429 ([projetos](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)) | Teto do tier: "service is paused" ([billing](https://aistudio.google.com/docs/billing#tier-spend-caps)). Limite do projeto: experimental. Spend cap do Cloud Billing pausa pedidos novos; alerta de orçamento comum não ([spend cap](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps)) |
| 3 | "Enforcement is not instantaneous" ([limites](https://developers.openai.com/api/docs/guides/spend-limits)); prazo não confirmado | Projeto: "10 minute latency period" ([billing](https://aistudio.google.com/docs/billing#project-spend-caps)). Spend cap: pedidos em andamento terminam e "cost overages are billed as normal" ([spend cap](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps)) |
| 4 | "minimum purchase is $5"; auto-reload ligado por padrão na configuração inicial; teto de recarga exclui compras manuais e "A recharge limit is not an API usage limit"; saldo negativo é possível e abatido da próxima compra ([pré-pago](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing)) | Prepay ou postpay; auto-reload opcional com ["Monthly Auto-Charge Limit"](https://aistudio.google.com/docs/billing#monthly-auto-charge-limit); uso informado tarde é cobrado ([ciclo](https://docs.cloud.google.com/billing/docs/how-to/billing-cycle)) |
| 5 | "Each project has its own API keys" ([projetos](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)) | Chave presa a um projeto, sem faturamento próprio; usar auth key com acesso mínimo ([chaves](https://aistudio.google.com/docs/api-key)) |
| 6 | "deleted keys cannot be used" ([chaves](https://help.openai.com/en/articles/4936850-where-do-i-find-my-openai-api-key)); instante e pedidos em andamento: não confirmado | Excluir é uma operação de duração indefinida; chave DELETED não é utilizável ([chaves](https://docs.cloud.google.com/api-keys/docs/create-manage-api-keys)). Uso anterior ou atrasado é cobrado ([ciclo](https://docs.cloud.google.com/billing/docs/how-to/billing-cycle)) |
| 7 | "start of each calendar month" ([projetos](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)); painel em UTC ([uso](https://help.openai.com/en/articles/10478918-reviewing-api-usage-and-costs)); fuso do bloqueio não confirmado | Tier: dia 1 ([billing](https://aistudio.google.com/docs/billing#tier-spend-caps)). AI Studio: fuso não confirmado. Só os budgets comuns do Cloud Billing usam "US and Canadian Pacific Time" ([budgets](https://docs.cloud.google.com/billing/docs/how-to/budgets)) |

## Preços: tarifa padrão, US$ por 1 milhão de tokens (02/01/2027)

Não é o cálculo completo de uma fatura. Anthropic: Claude ([P](https://platform.claude.com/docs/en/about-claude/pricing)). OpenAI e Google: ChatGPT/Codex ([OpenAI](https://developers.openai.com/api/docs/pricing), "Prices per 1M tokens"; [transcrição](https://developers.openai.com/api/docs/models/gpt-transcribe); [Google](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite), "$0.30 (text / image / video / audio)").

### Texto

| Modelo | Entrada | Saída | Cache: leitura | Cache: escrita |
| --- | --- | --- | --- | --- |
| claude-haiku-5-5, até 100 mil de entrada | 0,10 | 0,50 | 0,01 | 0,125 (5 min), 0,20 (1 h) |
| claude-haiku-5-5, acima de 100 mil | 0,50 | 2,50 | 0,05 | 0,625, 1,00 |
| claude-sonnet-5-6 | 2,00 | 10,00 | 0,10 | 2,50, 4,00 |
| claude-opus-5-6 | 4,00 | 20,00 | 0,20 | 5,00, 8,00 |
| gpt-6-luna, até 272 mil | 0,10 | 0,50 | 0,01 | 0,125 (30 min), 0,25 (12 h) |
| gpt-6-luna, acima de 272 mil | 0,20 | 0,75 | 0,02 | 0,25, 0,50 |
| gpt-6.1-terra, até 272 mil | 1,00 | 5,00 | 0,05 | 1,25, 2,50 |
| gpt-6.1-terra, acima | 2,00 | 7,50 | 0,10 | 2,50, 5,00 |
| gpt-6.2-sol, até 272 mil | 2,00 | 10,00 | 0,10 | 2,50, 5,00 |
| gpt-6.2-sol, acima | 4,00 | 15,00 | 0,20 | 5,00, 10,00 |
| gemini-3.5-flash-lite | 0,30 | 2,50 (inclui raciocínio) | 0,03 | armazenamento 1,00 por 1M por hora |

### Voz

| Modelo | Áudio (entrada / saída / cache) | Texto (entrada / saída / cache) | Imagem (entrada / cache) |
| --- | --- | --- | --- |
| gpt-realtime-2.1-mini (Cedar) | 10 / 20 / 0,30 | 0,60 / 2,40 / 0,06 | 0,80 / 0,08 |
| gpt-realtime-2.1 (voz ao vivo, pausada) | 32 / 64 / 0,40 | 4 / 24 / 0,40 | 5 / 0,50 |
| gpt-transcribe | US$ 0,0045 por minuto de áudio | | |

**Fora deste cálculo**, a conferir antes de usar: ferramentas pagas (busca na web da Anthropic, US$ 10 por mil), `inference_geo: us` (1,1×), lotes, endpoints regionais, outros níveis de serviço e modo Fast (no Opus, 8 / 40; depende da plataforma e não é o padrão).

## Lacunas

- Nada foi visto dentro das contas: nomes de menu, se o Google aceita US$ 5 e que opções existem para esta conta.
- Disponibilidade dos modelos e cobrança real não foram testadas.
- Anthropic: atraso do limite, fuso do limite do cliente e do workspace, limite por chave, teto e estado inicial da recarga, endereço do painel de uso.
- OpenAI e Google: fuso do bloqueio e instante em que a revogação vale.
- A proposta de reserva para voz e transcrição está no cofre privado e espera a decisão do Leonardo.

## Provas

- **Executado por mim:** sobre `6ae828a` com estes dois arquivos, no Linux: `npm test` 734/734, nenhum pulado; `xvfb-run -a npm run test:app` 15/15; `node scripts/version.js check` com v0.51.2.4 em todos os arquivos.
- **Revisão:** [parecer de b6b8be8](https://github.com/leomota2710-hub/Jarvis-/pull/61#issuecomment-8296418514), aprovado com condições; este commit as atende e pede nova revisão. As páginas citadas no parecer foram reconferidas pelo revisor.
- **Só lido:** as páginas citadas e o código (`credentials.js`, Settings, Ficha).
- **Não rodou:** nada pago, nada no Mac, nada em conta de provedor.
- **Só o Mac prova:** que as telas descritas em Agentes → Ficha e Settings batem com o app dele.

## Riscos e como voltar atrás

Só texto; reverter o commit. O risco é um menu de provedor ter mudado.

## Para o revisor

Conferir: as sete perguntas por provedor, os preços, nenhum limite chamado de rígido sem fonte, e o procedimento de troca e revogação.
