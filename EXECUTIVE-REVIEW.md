# Revisão semanal, versões e lixeira: contrato definitivo da v0.51.1

Para quem desenha a tela ou mexe no código. Só informações técnicas: este repositório é público, e todos os exemplos são inventados.
Este contrato vale mais que a proposta do PR 1 do `jarvis-cortex`. Mudanças futuras só acrescentam campos.

```js
await jarvisAPI.executive.review({ vaultPath, lang })            // leitura da tela inteira
await jarvisAPI.executive.memory(action, { vaultPath, lang, ...payload })
```

- `lang`: `'pt'` ou `'en'` (padrão). Muda só os `label` e a pergunta do Mac.
- `vaultPath`: o cofre pessoal, como em `DECISIONS.md`. O processo principal já conhece os cofres autorizados e o técnico, e compara com todos eles. Omitir o campo não tira nenhum da conferência.
- Toda resposta é `{ ok: true, ... }` ou `{ ok: false, error, why? }`. Os textos são dados: use `textContent`, nunca HTML.
- A tela manda intenções. `confirmed`, `over`, `approve`, `by` e qualquer campo que não esteja aqui são ignorados.
- Durante a gravação, tudo responde `recording`, sem conteúdo.

## Leitura: `executive:review`

```json
{
  "ok": true, "contract": "executive.review", "version": 1, "at": "2027-01-10T18:00:00.000Z",
  "week": { "from": "2027-01-04", "to": "2027-01-10", "zone": "Europe/Dublin" },
  "schedule": { "notice": true, "weekday": 0, "time": "18:00", "zone": "Europe/Dublin", "next": "2027-01-17T18:00:00.000Z" },
  "writing": true,
  "checked": { "memories": true, "decisions": true, "personal": "ok", "technical": "ok" }, "erasure": "ok",
  "decide": { "state": "ok", "rows": [
    { "id": "m9", "revision": "r9", "from": "memory", "op": "add", "kind": "contradiction", "type": "personal",
      "text": "Prefiro treinar à noite",
      "before": { "kind": "memory", "id": "m7", "revision": "r7", "text": "Prefiro treinar de manhã", "type": "personal", "sensitive": false,
        "source": { "kind": "leonardo", "id": null, "label": "Escrita à mão", "date": "2026-12-02" } },
      "after": { "id": "m9", "revision": "r9", "text": "Prefiro treinar à noite",
        "source": { "kind": "conversation", "id": null, "label": "Conversa", "date": "2027-01-08" } },
      "against": ["todas as que ela contradiz, no formato de before"],
      "sensitive": false, "private": [], "why": "contradiction", "reasons": ["contradiction"],
      "source": { "kind": "conversation", "id": null, "label": "Conversa", "date": "2027-01-08" },
      "actions": ["replace", "both", "keep", "later"] } ] },
  "memory": { "state": "ok", "limit": 12, "waiting": 0, "postponed": 1, "bulk": ["m3"], "rows": [
    { "id": "m3", "revision": "r3", "from": "memory", "op": "add", "type": "personal", "text": "Prefiro reuniões curtas",
      "before": null, "after": { "id": "m3", "revision": "r3", "text": "Prefiro reuniões curtas", "source": {} }, "against": [],
      "sensitive": false, "private": [], "why": "said", "reasons": [], "source": {}, "actions": ["approve", "reject", "later"] } ] },
  "objectives": { "state": "not-built", "rows": [] },
  "recommendations": { "state": "not-built", "rows": [], "limit": 3 }
}
```

- **Um item aparece em uma área só.** `decide` pede uma resposta por item; `memory` traz as comuns. As duas somadas têm no máximo 12, das mais antigas para as novas. `waiting` são as que vêm depois destas, e `postponed` as adiadas para a próxima semana.
- `state`: `ok`, `empty` ou `not-built`.
- `kind` só existe em `decide`: `contradiction`, `health` ou `money`. Um item pode ter mais de um motivo: use `reasons`.
- `why`: o motivo principal, ou `said` (dito por ele no chat) e `proposed` (proposto pelo agente Memória, a partir da v0.51.6).
- `type`: `personal`, `episodic`, `strategic`, `operational` ou `reflective`.
- `against[].kind`: `memory`, `proposal` (outra proposta, mais antiga) ou `decision`. Contra uma decisão, `replace` não existe: uma decisão só muda no registro dela.
- `source.kind`: `conversation`, `leonardo`, `memory` ou `decision`. `source.id` é `null` quando não há registro para abrir. As conversas ainda não têm identificador guardado, por isso `null`.
- `checked.personal` e `checked.technical`: `ok`, `none` (não configurado) ou `unavailable` (configurado, e não pôde ser lido). `personal` fica `unavailable` se **qualquer** cofre autorizado estiver fora, mesmo que o selecionado esteja disponível.
- `checked.decisions: false`: um dos dois está `unavailable`. A tela deve dizer isso. `bulk` vem vazio, e nada novo passa a valer: aprovar, lote, `add`, `edit`, `restore` e `unbin` respondem `unavailable` com `why: "decisions-unread"`. Recusar, adiar, remover e apagar continuam possíveis.
- `erasure: "failed"`: a lista do que foi apagado para sempre não pôde ser gravada. Nada é apagado enquanto isso durar.
- `writing: false`: a gravação de memória está desligada em Settings. Só remover, apagar, esquecer um cofre e mudar o aviso funcionam.
- `op` é sempre `add` nesta versão. `edit` e `delete` virão com o agente Memória. A tela deve ignorar um `op` ou `kind` que não conheça, sem quebrar.

## Ações: `executive:memory`

| Ação | Envia | Devolve |
| --- | --- | --- |
| `settle` | `{ id, revision, choice, text?, type? }` | `{ choice, row }`. `row` é a memória que ficou, ou `null` |
| `settle-bulk` | `{ items: [{ id, revision }] }`, até 12 | `{ done: [id] }`, ou a recusa inteira com `refused: [{ id, error, why }]` |
| `list` | `{}` | `{ rows: [memória] }` |
| `history` | `{ id }` | `{ id, revision, binned, rows: [{ version, text, type, at, by, source, current }] }`, da mais nova para a mais antiga |
| `restore` | `{ id, version, revision }` | `{ row }`. Voltar a uma versão cria outra; nada se perde |
| `add` | `{ text, type }` | `{ id }`. Escrita à mão, já aprovada |
| `edit` | `{ id, revision, text, type? }` | `{ row }`. Só para memória aprovada |
| `remove` | `{ id, revision }` | `{}`. Vai para a lixeira |
| `bin` | `{}` | `{ rows: [memória + { deletedAt, goneAt }] }` |
| `unbin` | `{ id, revision }` | `{ row }`. Volta com as versões e a situação que tinha |
| `erase` | `{ id, revision }` | `{ copies: { encrypted, legacy } }`. Vale para a lixeira e para uma memória em uso |
| `vaults` | `{}` | `{ rows: [{ id, revision, name, path, available, selected }] }`: os cofres pessoais autorizados |
| `vault-forget` | `{ id, revision }` | `{ path, selected }`. Revoga a autorização da pasta. `selected: true` pede que a tela solte o cofre e as notas já carregadas |
| `schedule` | `{ notice?, weekday?, time? }` | `{ schedule }`. `weekday` 0 é domingo |

Uma memória: `{ id, revision, text, type, status, created, updated, versions, sensitive, private, source }`. `status`: `approved` ou `pending`. `by`: `leonardo` ou `memory-agent`.

**`choice`** é uma das `actions` da linha:

| `choice` | O que acontece |
| --- | --- |
| `approve` | Vale. `text` corrige a redação antes |
| `both` | A nova vale, e as outras continuam |
| `replace` | A memória antiga recebe o texto novo e guarda o antigo como versão. Outras contrariadas vão para a lixeira |
| `keep`, `reject` | A proposta vai para a lixeira, e o mesmo texto não é proposto de novo enquanto estiver lá |
| `later` | Volta na próxima revisão semanal |

**Texto corrigido que passa a contradizer algo:** nada é gravado, e a resposta é `{ ok: false, error: 'stale', why: 'contradiction', row }`. Mostre `row` e repita `settle` com o mesmo `text`, a `revision` de `row` e a escolha dele.

## Erros

| `error` | Quando |
| --- | --- |
| `stale` | O que ele viu mudou. `why`: `changed`, `contradiction`, `already-settled`, `in-bin`, `expired`. Leia a tela de novo |
| `refused` | No lote, um item precisa de resposta própria. `why`: `contradiction`, `sensitive`, `not-shown` (adiado ou depois dos 12) |
| `invalid` | Pedido malformado. Com `why`: `duplicate` ou `limit` (600 memórias) |
| `person` | Faltou um toque ou uma tecla real |
| `declined` | Ele cancelou a pergunta do Mac |
| `unavailable` | Falha. Com `why`: `decisions-unread` (um cofre configurado não pôde ser lido) ou `not-durable` (nada mudou, porque a lista que garante o `erase` ou o `vault-forget` não pôde ser gravada) |
| `duplicate`, `limit` | Só em `add` |
| `off`, `recording`, `vault`, `not-found` | Gravação de memória desligada, câmera, cofre não autorizado, não existe |

## Regras que a tela não muda

1. **Uma aprovação vale para o texto mostrado.** `revision` cobre a proposta e todos os textos que ela contradiz. Se qualquer um mudar, é recusada. Uma `revision` usada não volta a valer, mesmo que a memória volte ao mesmo estado: remover, devolver e adiar também a mudam.
2. **O lote é tudo ou nada.** Uma transação confere de novo cada item (existe, espera resposta, mesma revisão, está nos 12, sem contradição, sem saúde nem dinheiro) e grava todos ou nenhum. Isso acontece antes da pergunta do Mac e outra vez depois dela.
3. **Cada mudança gasta um toque ou uma tecla reais**, vistos pelo processo principal nos últimos 15 segundos.
4. **O Mac pergunta**, com os textos e Cancelar como padrão, em: lote, `erase`, e sempre que algo de saúde, dinheiro ou em contradição passa a valer, por aprovação, `add`, `edit`, `restore` ou `unbin`. Os textos aparecem inteiros; se não couberem, a pergunta continua em outras janelas ("1/3"), e cada uma precisa de um sim. Mudar só a categoria não pergunta. A tela não precisa de confirmação própria.
5. Não existe ação que atravesse áreas, nem exclusão em lote.
6. O canal antigo `mnemosyne:action` não corrige, aprova nem apaga mais. `add` por ele é o mesmo `add` daqui, com as mesmas regras (o campo lá se chama `kind`).
7. Gravação de tela, gravação de memória e decisões são conferidas quando a mudança chega a sua vez e outra vez logo antes de gravar.
8. Versões antigas, lixeira e propostas nunca chegam a uma IA, a um agente ou a uma missão.

## Memórias apagadas e cópias antigas

| Situação | Regra |
| --- | --- |
| `remove` | Lixeira por 30 dias |
| `erase`, ou fim dos 30 dias | O texto e as versões saem do banco na hora |
| Cópias diárias cifradas | Nunca são reescritas. O texto some quando 14 cópias mais novas as substituem. Só há cópia nos dias em que o JARVIS abre |
| Recuperar uma cópia | Tudo que foi apagado para sempre é retirado do arquivo recuperado, com as versões |
| Banco reposto à mão a partir de uma cópia | Ao abrir, o que foi apagado para sempre sai de novo |
| Cópias antigas sem cifra | Contadas em `copies.legacy`. O JARVIS não as apaga: a decisão é do fundador |
| Exportações, Time Machine, conversas e notas do cofre | Fora do alcance, e a pergunta do Mac diz isso |

A lista do que foi apagado tem só o identificador e a data. Fica no banco e em `erased.json`, ao lado dele, e é gravada no disco **antes** de o texto sair. Se não puder ser gravada, `erase` é recusado. Sem ela, nenhuma cópia é recuperada. Inclui os identificadores das propostas que viraram a memória apagada por `replace`. `copies` conta as cópias feitas desde o dia em que a memória nasceu: elas *podem* ter o texto.

## Esquecer um cofre

- `id` e `revision` vêm de `vaults`. Um caminho enviado pela janela não é aceito. Depois da pergunta do Mac, o cofre exato é conferido de novo: se a pasta mudou, a resposta é `stale`.
- Pede um toque real e a pergunta do Mac, com o caminho inteiro. É recusado durante a gravação de tela.
- Nenhum arquivo, nota, memória, decisão ou cópia é apagado, e os outros cofres continuam autorizados. O JARVIS deixa de ler e escrever nela, e as decisões guardadas nela não contam mais na conferência.
- A revogação fica em `vault-forgotten.json` e vale mais que qualquer outra regra: um clone que seria aceito sozinho não volta. Só escolher a pasta de novo, na janela do Mac, a autoriza.
- Serve também para uma pasta que não existe mais, e libera as aprovações que ela bloqueava. Nada pendente é aprovado sozinho: cada item continua à espera.
- Se era o último cofre, `personal` fica `unavailable` e as aprovações seguem pausadas até outro ser escolhido. A ausência de decisões nunca passa por conferência feita.
- O cofre técnico não aparece aqui. A v0.50.1 não conhece essa lista: ao voltar para ela, um clone verificado é aceito de novo.

## Aviso semanal

Domingo às 18:00 em `Europe/Dublin`, com o horário de verão, pelo relógio único do app. Uma vez por semana, só se houver algo para revisar, e diz só a quantidade. Se o Mac estava desligado, vem uma vez quando o JARVIS abre. Durante a gravação e o Lock In, espera.

## Código, testes e volta

- `executive/ledger.js` (versões, lixeira, lote), `executive/weekly.js` (horário), `executive/index.js` (canais e regras), `executive/scope.js` (quais cofres são conferidos), `describeMemory` em `cortex/confirm.js`. Seis tabelas novas; a tabela `memories` não mudou.
- `test/memory-review.test.js` roda no `npm test`. No app real, à mão: `electron test/e2e/memory-review.js <pasta nova>`.
- **Voltar para a v0.50.1** é seguro: ela lê as memórias normalmente e não mostra a lixeira. O que ela apagar é apagado para sempre, com as versões, quando a v0.51.1 abrir de novo. Isso vale para toda memória que a v0.51.1 já viu, com ou sem versões. Uma memória criada **e** apagada durante a volta à v0.50.1 nunca é vista pela v0.51.1, e pode reaparecer ao recuperar uma cópia feita naquele intervalo.
- **Tela:** `renderer/mnemosyne-ui.js`, desenhada pelo ChatGPT, no painel Memória.

## Limites

- Contradição, saúde e dinheiro são achados por regras fixas de palavras, sem IA. Podem escapar alguns, e haver alarme falso.
- Só propostas são comparadas. Duas memórias já aprovadas que se contradizem não aparecem.
- Hoje as propostas vêm só da opção "sugerir memórias" do chat, desligada por padrão. O agente Memória é a v0.51.6.
- Os 12 são por vez: ao responder, as seguintes aparecem.
- Um código malicioso na janela poderia usar um toque real para mudar uma memória comum. Lote, exclusão definitiva, contradição, saúde e dinheiro dependem da pergunta do Mac, e o resto pode ser desfeito.
