# Registro de decisões: contrato definitivo da v0.50.0

Revisado depois da revisão independente do ChatGPT. As telas podem ser feitas sobre ele: mudanças futuras só acrescentam campos.

Para quem desenha as telas ou mexe no código. Só informações técnicas: este repositório é público. A base está em `CORTEX.md`.

## Onde fica cada decisão

| Tipo | Lugar | Quem lê fora do JARVIS |
| --- | --- | --- |
| Pessoal (`personal`, o padrão) | `<cofre pessoal>/Memory/decisions/<id>.md` | Ninguém |
| Técnica (`technical`) | `jarvis-cortex/decisions/<id>.md` | Claude e ChatGPT |

Um arquivo por decisão, no formato de `CORTEX.md`. Nada é editado nem apagado: toda mudança é um registro novo. Campos opcionais que a
v0.50.0 acrescenta à etiqueta: `area`, `settles` (propostas que este registro responde), `against` (decisões que ele pode contradizer) e
`confirm: yes` (exige um sim individual). O corpo tem as linhas `Decisão:`, `Recusado:`, `Motivo:`, `Data da decisão original:` e `Observação:`.
Sem motivo dito, fica `não informado`. Nenhuma IA escreve nesse registro.

## Comandos (chat e voz, sem IA e sem custo)

- `Decisão: <texto>`, `Decisão técnica: <texto>`, `Decision: ...`, `Technical decision: ...`. No mesmo texto, se quiser: `Motivo: ... Recusado: ... Área: ... Substitui: <id ou referência>`.
- `O que eu decidi sobre <tema>?`, `minhas decisões`, `what did I decide about <topic>`.
- Quando há uma pergunta aberta: `a nova`, `a antiga` ou `as duas`.

## Chamada única

```js
await jarvisAPI.decisions(action, { vaultPath, lang, ...payload })   // { ok: true, ... } ou { ok: false, error }
```

Na janela, use `decisionCall(action, payload)`, que preenche `vaultPath` e `lang` (`'pt'` ou `'en'`, só o idioma da pergunta do Mac).
`vaultPath` vale só para aquela operação. Vazio: só o cofre técnico. Inexistente, relativo ou não autorizado: `error: 'vault'`, e nada é lido nem escrito.

| `action` | `payload` | Devolve |
| --- | --- | --- |
| `list` | `{ space?, area?, state?, query? }` | `{ rows, counts, connected: { personal, technical } }`. Com `query`, até 40, por relevância |
| `history` | `{ id }` | `{ rows }`, da primeira para a última: versões trocadas, propostas (`settled`), as respostas a elas e os dois lados de um conflito |
| `say` | `{ text, voice? }` (a frase inteira) | `{ id, space, area, reason, replaced?, sent? }` ou, se puder contradizer, também `question` |
| `settle` | `{ id, choice: 'new' \| 'both' \| 'old', against, text?, voice? }` | `{ id, choice }`. `text` corrige a redação antes de aprovar |
| `settle-all` | `{ ids }` | `{ done, left }`. `left` são as que exigem um sim individual |
| `withdraw` | `{ id }` | Deixa de valer; o histórico fica |
| `import` | `{}` | Abre a janela do Mac. `{ added, duplicates, refused: [{ ref, error }] }` |

**`against` em `settle`:** os `id` das decisões que a tela mostrou como possível contradição (`[]` se nenhuma). A aprovação confere tudo de novo. Se houver
qualquer contradição que não foi mostrada, nada é escrito e a resposta é:

```js
{ ok: false, error: 'conflict', question: { id, space, decision, against: [decisão, ...] } }
```

Mostre a `question` (com o texto corrigido em `decision`) e repita `settle` com esse `text`, com os novos `id` em `against` e com a escolha dele:
`'new'` (a nova substitui todas as mostradas), `'both'` (todas valem) ou `'old'` (a proposta é guardada).

Uma decisão em `rows`:

```js
{ id, space, area, title, decision, refused, reason, note, decided, decidedTo, recorded, author, origin, ref,
  state, replaces, replacedBy: [], settles: [], settledBy: [], against: [], confirm, sensitive, private: [], together }
```

- `state`: `current` (vale), `proposed` (espera resposta), `conflict` (registros ambíguos, ninguém recebe), `replaced`, `withdrawn` e, só no histórico, `settled` (proposta já respondida).
- `area`: `health`, `money`, `training`, `content`, `business`, `projects`, `routine`, `general`. É só um rótulo de organização, e não dá acesso a nada.
- `sensitive` e `private` (`['health', 'money']`): calculados pela decisão, pelo motivo, pelo recusado, pela observação, pelo título e pela área. Um rótulo não os desliga, nem a correção do texto de uma proposta.
- `against`: numa proposta, o que ela pode contradizer agora.
- `reason` e `refused` são `null` quando não informados: a tela diz isso, sem completar.
- `together: true` marca as únicas propostas que podem entrar em "aprovar todas".
- Para aprovar uma proposta sem contradição, `choice: 'both'`. Para recusar, `'old'`.

Erros: `off` (gravação de memória desligada), `vault`, `person` (falta um toque ou tecla), `declined` (ele cancelou a pergunta do Mac), `changed` (os registros mudaram
durante a pergunta), `conflict`, `held` (toca uma decisão já em conflito, que precisa ser resolvida antes), `partial` (a nova vale, mas uma das antigas não saiu), `recording`,
`missing` (cofre não ligado), `duplicate`, `area`, `not-found`, `settled`, `state`, `secret`, `contact`, `personal`, `empty`, `limit`, `cancelled`, `invalid`, `refused`, `unavailable`. As frases prontas
nas duas línguas estão em `JarvisDecisionsUI.error(r, pt)`.

## Confirmação ligada à ação

1. Toda mudança gasta um toque ou uma tecla reais, vistos pelo processo principal nos últimos 15 segundos. Um toque vale uma mudança só.
2. **Por voz (desde a v0.51.2.1), a regra é a mesma:** um toque ou uma tecla por mudança. O microfone aberto não autoriza nada, porque a janela consegue abri-lo sozinha. Em `say` e `settle` com `voice: true`, o toque vale por até 2 minutos (tempo de apertar Talk, falar e transcrever), e some no primeiro uso. A resposta a uma contradição é outra mudança e pede outro toque. Sem ele, a resposta é `person`, nada é escrito, e o JARVIS pede um clique ou uma tecla e que a frase seja repetida.
   Segurar uma tecla, ou a letra que ela escreve, não é outro toque. Vários toques seguidos não se somam.
3. Estas operações abrem uma pergunta do próprio Mac, com o texto exato que será gravado e o que deixa de valer: registrar, aprovar, recusar ou substituir algo de saúde ou dinheiro; aprovar uma proposta marcada com `confirm`; "não vale mais"; e "aprovar todas" (uma pergunta só, com a lista).
4. A janela do app não desenha essa pergunta nem a responde. O botão padrão é Cancelar. Se os registros mudarem enquanto ela está aberta, nada é escrito.

A tela não precisa de confirmação própria nesses casos: seria pedir duas vezes.

**Tela atual:** `renderer/decisions-ui.js`, simples, no painel Memória. O ChatGPT faz a definitiva. Mantenha `said`, `settled`, `listed` e `error`, que o chat e a voz usam. `said`, `settled` e `error` aceitam um terceiro argumento, `voice`, que troca só a frase.

## Regras que a tela não muda

1. O que o fundador diz com `Decisão:` vale na hora, salvo se puder contradizer outra. Então fica como proposta, a antiga continua valendo, e a pergunta aparece. Com `Substitui:`, só a decisão nomeada sai sem pergunta. Se for sensível, o Mac confirma antes.
2. O que vem de um arquivo entra sempre como proposta. O mesmo texto nunca entra duas vezes, nem depois de recusado, e nenhuma memória existente é alterada.
3. Saúde, dinheiro, contradições e itens marcados nunca são aprovados em conjunto. Cada item do lote é conferido de novo depois do anterior.
4. Com a gravação de memória desligada em Settings, o processo principal recusa toda escrita: decisões, importação, recado técnico, diário, inbox, conversas, tarefas, notas dos agentes e memórias novas.
5. Uma decisão passada orienta. Ela não autoriza gasto, publicação, envio, exclusão nem entrada na `main`.

## Quem recebe o quê

A porta (`cortex/gate.js`) entrega até 5 decisões que valem e tocam a pergunta, em até 1.600 caracteres (1.200 para agentes e missões).

| Leitor | Pessoais | Técnicas | Saúde e dinheiro |
| --- | --- | --- | --- |
| Chat, conselho | Todas as áreas | Sim | Sim, se tocam a pergunta |
| Voz, ao começar | As mais recentes | Sim | Nunca |
| Pesquisa na web | Nenhuma | Sim | Nunca |
| Agente ou missão | Só as áreas dele (`cortex/identity.js`) | Sim | Nunca |

"Nunca" vale para os dois cofres e para qualquer campo. Uma decisão técnica que fala de custos também não chega aos agentes. Na voz ao vivo, a ferramenta
`recall_decisions` é o próprio JARVIS respondendo ao fundador e pode trazer as sensíveis.

A missão usa o leitor `mission` com o `id`. Objetivo e destino vêm do banco, no processo principal, e a missão precisa estar em andamento. As decisões
entram no cálculo do limite da missão, e uma busca na web que repita um trecho delas é recusada.

## Identidade e permissões (antecipado da v0.51)

- Só a página principal do app fala com o processo principal; um quadro dentro dela, não.
- Leitor, agente ou missão desconhecidos não recebem nada. Com os agentes pausados, nenhum agente recebe.
- Uma pasta só é lida ou escrita como cofre se foi escolhida na janela do Mac, se é o clone verificado do repositório privado ou se o fundador permitiu uma vez. Cada operação usa o caminho real, conferido na hora. Nenhum cofre fica guardado entre operações.
- `memory:writing`: a janela informa a configuração ao abrir e a cada mudança. Até lá, nada é escrito.

**Limites honestos:** a janela não guarda mais as outras notas pessoais desde a v0.51.2, mas ainda faz as chamadas às IAs, até a v0.51.3. Um código malicioso dentro dela poderia aproveitar um
toque real, uma vez e em até 2 minutos (dizendo que foi por voz), para gravar uma decisão não sensível diferente: o processo principal vê o toque, mas não ouve o que foi dito. Poderia também se passar pelo chat ou religar a gravação de memória. As sensíveis dependem da pergunta do Mac. Sensibilidade, contradição e
área são achadas por listas de palavras, em português e inglês: podem escapar algumas e haver alarme falso. A lista de sensíveis é larga de propósito.

## Testes

`test/decisions.test.js` roda no `npm test`. No app real, à mão, com dados inventados: `electron test/e2e/decisions.js <pasta nova>`.
