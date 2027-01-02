# Notas pessoais isoladas: contrato definitivo da v0.51.2

Para quem desenha a tela ou mexe no código. Só informações técnicas: este repositório é público, e todos os exemplos são inventados.
Este contrato vale mais que a proposta do PR 1 do `jarvis-cortex`. Mudanças futuras só acrescentam campos.

Até a v0.51.1, a janela recebia o texto de todas as notas do cofre (`vault:read`). Esse canal não existe mais. O texto fica no processo principal (`notes/index.js`), e a janela diz para que quer as notas.

```js
await jarvisAPI.notes.map({ vaultPath })
await jarvisAPI.notes.view({ vaultPath, purpose, date? })
await jarvisAPI.notes.open({ vaultPath, id })
await jarvisAPI.notes.search({ vaultPath, query, recall?, voice? })
await jarvisAPI.notes.log()
```

- Resposta: `{ ok: true, contract: 'notes.<canal ou finalidade>', version: 1, at, ... }` ou `{ ok: false, error }`.
- Os textos são dados: use `textContent`, nunca HTML. Senhas e chaves já saem ocultas.
- Campos que não estão aqui, como `confirmed`, são ignorados.
- Registros de decisões não aparecem aqui: eles têm o próprio canal (`DECISIONS.md`).

## Canais

| Canal | Pede | Devolve |
| --- | --- | --- |
| `map` | Nada | `{ rows: [{ id, title, folder, updated, links: [id] }], total, skipped, failed, clipped }` |
| `open` | **Um clique real** | `{ note: { id, title, folder, updated, text, clipped } }`, até 12.000 caracteres |
| `search` | **Uma tecla ou um clique real por busca**, também na voz | `{ rows: [{ id, title, folder, score, snippet }], total, phrases: [id] }` |
| `view` | Nada | Um resultado já calculado, na tabela abaixo |
| `log` | Nada | `{ rows: [{ at, purpose, count, refused }] }`, os 200 mais recentes |

- `id` é opaco e muda quando o app reabre. Um caminho no lugar do `id` não abre nada.
- `updated` é a data do arquivo no Mac. Depois de um clone novo, é a data do clone.
- `links` traz só os `[[links]]` escritos na nota. Um nome que serve para duas notas não vira ligação.
- **Clique real:** o botão do mouse, o toque, ou Enter e Espaço, vistos pelo processo principal nos últimos 5 segundos. Cada um abre uma nota. Digitar uma letra não abre.
- `search`: até 150 linhas, das melhores para as piores. `snippet` tem até 160 caracteres e vem nas 20 primeiras; nas outras é `''`. `phrases` são todas as notas que contêm a frase exata. Cada tecla vale uma busca, então espere ele parar de digitar.
- **Voz:** a permissão do microfone deixa o JARVIS ouvir, e não autoriza nenhuma busca. Com `voice: true`, a tecla ou o clique vale por até 2 minutos (tempo de apertar Talk, falar e transcrever), em vez de 15 segundos, e continua valendo uma busca só. Sem ele, a resposta é `person`, e o JARVIS pede um clique ou uma tecla e que a pergunta seja repetida.
- `recall: true` é a pergunta de memória: "what do you remember/know about...", "o que você/voce lembra sobre/de...", "você se lembra do/da..." um assunto, ou "você se lembra de..." quando o assunto começa por artigo. "O que você sabe sobre..." só entra se ele nomear as notas dele: "nas minhas notas", "das minhas notas" ou "na minha memória". "Nas notas musicais" não basta. A busca usa só o assunto, sem essa indicação. "Você se lembra de..." sem artigo, pedido de ação futura, pergunta de conhecimento geral e pergunta composta seguem para a conversa. O prefixo "Jarvis," vale só para estas consultas. Até 4 notas, cada uma com `excerpt` de até 900 caracteres. Pela voz, vem só o `snippet`.
- No recall, a nota só entra se cada termo obrigatório aparecer nela e pelo menos um for forte. Forte: termo inteiro igual, ou o par `turquesa`/`turquoise` e `remo`/`rowing`. Fraco: radical ou prefixo de 5 letras. Fraco sozinho não basta. Só no final da consulta, estas oito expressões saem: `que eu uso`, `que voce usa`, `that I use`, `that you use`, `that I am using`, `that you are using`, `that I used`, `that you used`. Fora do final, e em `helmet use`, o termo continua obrigatório. Consulta só com termo acessório: ausência. Termo único com mais de 4 notas fortes, somando o cofre e a memória local, devolve `ambiguous: true` e pede para precisar o assunto, sem dizer que não há memória. A pergunta de recall e a resposta local ficam fora do histórico enviado a um fornecedor, do resumo e do contexto de voz, inclusive quando já estavam guardadas sem a marca de privado. Isso inclui perguntas que o detector anterior reconhecia, como "O que voce sabe sobre..." e "Lembras-te de..." sem artigo. O histórico original permanece completo. A voz oficial é Cedar. A fala de uma resposta de memória privada depende de um ajuste explícito, persistente e revogável, desligado por padrão. Ligado, só o texto da fala vai à OpenAI, inclusive o trecho curto da memória: sem o cofre, sem chave e sem o histórico privado. Dentro do limite financeiro autorizado, a conversa não pede outra aprovação. Sem o ajuste, sem orçamento ou sem Cedar, a resposta fica por escrito. Confirmações de ação crítica continuam. Termo genérico em até 4 notas ainda pode voltar. A elegibilidade vale sobre o texto original. O trecho prioriza o termo ou a tradução autorizada, inclusive com acento ou Unicode decomposto e quando o termo só aparece no caminho da nota, e respeita 160 caracteres na voz e 900 no chat. Recência só ordena o que já é elegível. `scoreNote` não decide o recall. Na memória local, caminho, id e outros metadados artificiais não criam relevância.
- Assunto só `me`, `mim` ou `myself`: depois da mesma tecla ou do mesmo clique, só `Memory/profile.md` na raiz do cofre. Perfil ausente ou vazio: ausência. Cofre indisponível continua `vault` ou `unavailable`. Sem autorização: `person`. Gravação: `recording`.

## Finalidades de `view`

| `purpose` | Devolve |
| --- | --- |
| `briefing` | `{ found, note, topics }`: as seções conhecidas de `Memory/briefing.md` e as linhas de cada tema |
| `training` | `{ plan: { coachLines, coachSource, pain } }`: o que o treinador escreveu para hoje, e se há menção a dor ou doença |
| `tasks` | `{ found, snapshot: { tasks, counts }, bridge }`: até 15 tarefas e as contagens |
| `agents` | `{ found, filled, reports, office }`: o estado de cada agente |
| `counts` | `{ counts, templates }`: os números do Segundo cérebro |
| `reflection` | `{ vault: { journal, briefing, tasks } }` do dia em `date` (`AAAA-MM-DD`): contagens e até 5 tarefas abertas |

`agents` e `counts` não estavam na proposta. Foram acrescentadas porque telas que já existem dependem delas.

## Erros

| `error` | Quando |
| --- | --- |
| `person` | Faltou o clique ou a tecla. O microfone aberto não basta. Nada foi lido |
| `recording` | Gravação de tela. Vale também se ela começar no meio da leitura ou durante a última conferência do cofre: a gravação é a última coisa verificada antes da resposta. A janela também descarta uma resposta que chegue com a gravação já ligada. O registro também fica oculto |
| `refused` | Finalidade que não existe |
| `vault` | Pasta não autorizada, ou esquecida, inclusive durante a leitura |
| `not-found`, `invalid`, `unavailable` | Nota que não existe mais ou `id` de outro dia; pedido malformado; a pasta não pôde ser lida |

## Transparência

`log` diz quando, para quê, quantas notas e se foi recusado. Nunca diz título, caminho nem texto. As leituras feitas para uma IA aparecem como `ai:chat`, `ai:agent` e assim por diante. Fica só na memória e recomeça quando o app reabre.

O fundador deixou a tela de `log` para depois.

## Onde a nota aparece

No painel Memória, a nota abre logo abaixo do mapa (`renderer/memory-atlas.js`), venha o clique do mapa, dos botões, de uma referência ou da lista. O antigo painel no fim da página saiu.

- Mostra título, caminho, conteúdo, referências e o botão Fechar. Enquanto lê, mostra "Abrindo a nota…".
- O nó escolhido ganha um anel. A página só rola se o painel não couber inteiro na tela. Sem animação e sem laço de desenho.
- Uma resposta atrasada não troca a nota escolhida por último, nem reabre uma que foi fechada.
- `mount(...)` recebe `open(id)` no lugar de `select` e devolve `{ open(id) }`.

## O que mudou para quem usa

- As telas mostram o mesmo de antes. As duas buscas do painel Memória respondem 0,2 segundo depois de parar de digitar.
- "O que você lembra sobre..." por voz cita trechos menores. Numa conversa longa sem tocar no Mac, cada nova busca nas notas pede um clique ou uma tecla.
- Com a leitura do cofre desligada em Settings, o briefing não usa mais as linhas de treino do cofre.
- Se a busca não puder ser feita, o JARVIS diz isso, em vez de dizer que não encontrou nada.

## O que ainda chega à janela

- **Títulos e pastas** de todas as notas.
- **O resultado das finalidades**, que inclui linhas do briefing, das tarefas e do treino.
- **O contexto de uma IA.** O chat e a voz ainda partem da janela, e `cortex:context` entrega a ela trechos escolhidos (até 22.000 caracteres por pergunta) sem pedir um clique. Um código malicioso na janela poderia fazer muitas perguntas e juntar trechos. Isso só se fecha quando o chat for para o processo principal, na v0.51.3 (3B e 3C). Enquanto isso, cada leitura aparece no registro.
- **Um clique verdadeiro** pode ser aproveitado por um código malicioso para abrir uma nota diferente da que foi clicada, ou fazer uma busca diferente: uma por clique. O processo principal vê a tecla e o clique, mas não ouve o que foi dito.

## Código, testes e volta

- `notes/index.js` (canais e regras). O cálculo de cada finalidade usa os mesmos módulos de antes, agora chamados no processo principal.
- `test/personal-notes.test.js` roda no `npm test`. No app real, à mão: `electron test/e2e/personal-notes.js <pasta nova>`.
- Para experimentar sem tocar nos dados reais: `npm run notes:try`. O teste pago por voz (`-- voice`) está desligado até passar pelo controle central de gastos.
- **Voltar para a v0.51.1** é seguro: nenhum arquivo, banco ou formato mudou.
