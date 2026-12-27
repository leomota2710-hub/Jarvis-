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
| `search` | Uma tecla ou um clique real; na voz, o microfone aberto por ele | `{ rows: [{ id, title, folder, score, snippet }], total, phrases: [id] }` |
| `view` | Nada | Um resultado já calculado, na tabela abaixo |
| `log` | Nada | `{ rows: [{ at, purpose, count, refused }] }`, os 200 mais recentes |

- `id` é opaco e muda quando o app reabre. Um caminho no lugar do `id` não abre nada.
- `updated` é a data do arquivo no Mac. Depois de um clone novo, é a data do clone.
- `links` traz só os `[[links]]` escritos na nota. Um nome que serve para duas notas não vira ligação.
- **Clique real:** o botão do mouse, o toque, ou Enter e Espaço, vistos pelo processo principal nos últimos 5 segundos. Cada um abre uma nota. Digitar uma letra não abre.
- `search`: até 150 linhas, das melhores para as piores. `snippet` tem até 160 caracteres e vem nas 20 primeiras; nas outras é `''`. `phrases` são todas as notas que contêm a frase exata. Cada tecla vale uma busca, então espere ele parar de digitar.
- `recall: true` é a pergunta "o que você lembra sobre...": até 4 notas, cada uma com `excerpt` de até 900 caracteres. Pela voz, vem só o `snippet`.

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
| `person` | Faltou o clique, a tecla ou o microfone. Nada foi lido |
| `recording` | Gravação de tela. Vale também se ela começar no meio da leitura. O registro também fica oculto |
| `refused` | Finalidade que não existe |
| `vault` | Pasta não autorizada, ou esquecida, inclusive durante a leitura |
| `not-found`, `invalid`, `unavailable` | Nota que não existe mais ou `id` de outro dia; pedido malformado; a pasta não pôde ser lida |

## Transparência

`log` diz quando, para quê, quantas notas e se foi recusado. Nunca diz título, caminho nem texto. As leituras feitas para uma IA aparecem como `ai:chat`, `ai:agent` e assim por diante. Fica só na memória e recomeça quando o app reabre.

**Para o ChatGPT:** ainda não há tela para `log`. Nenhuma outra parte visual mudou nesta entrega.

## O que mudou para quem usa

- As telas mostram o mesmo de antes. As duas buscas do painel Memória respondem 0,2 segundo depois de parar de digitar.
- "O que você lembra sobre..." por voz cita trechos menores.
- Com a leitura do cofre desligada em Settings, o briefing não usa mais as linhas de treino do cofre.
- Se a busca não puder ser feita, o JARVIS diz isso, em vez de dizer que não encontrou nada.

## O que ainda chega à janela

- **Títulos e pastas** de todas as notas.
- **O resultado das finalidades**, que inclui linhas do briefing, das tarefas e do treino.
- **O contexto de uma IA.** O chat e a voz ainda partem da janela, e `cortex:context` entrega a ela trechos escolhidos (até 22.000 caracteres por pergunta) sem pedir um clique. Um código malicioso na janela poderia fazer muitas perguntas e juntar trechos. Isso só se fecha quando o chat for para o processo principal, na v0.51.3 (3B e 3C). Enquanto isso, cada leitura aparece no registro.
- **Um clique verdadeiro** pode ser aproveitado por um código malicioso para abrir uma nota diferente da que foi clicada: uma por clique.

## Código, testes e volta

- `notes/index.js` (canais e regras). O cálculo de cada finalidade usa os mesmos módulos de antes, agora chamados no processo principal.
- `test/personal-notes.test.js` roda no `npm test`. No app real, à mão: `electron test/e2e/personal-notes.js <pasta nova>`.
- Para experimentar sem tocar nos dados reais: `npm run notes:try`.
- **Voltar para a v0.51.1** é seguro: nenhum arquivo, banco ou formato mudou.
