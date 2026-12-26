# Registro de decisões: contrato (v0.50.0)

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
await jarvisAPI.decisions(action, { vaultPath, ...payload })   // { ok: true, ... } ou { ok: false, error }
```

| `action` | `payload` | Devolve |
| --- | --- | --- |
| `list` | `{ space?, area?, state?, query? }` | `{ rows, counts, connected: { personal, technical } }`. Com `query`, até 40, por relevância |
| `history` | `{ id }` | `{ rows }`, da primeira versão para a última |
| `say` | `{ text, voice? }` (a frase inteira) | `{ id, space, area, reason, replaced?, sent? }` ou, se puder contradizer, também `question: { id, decision, against: [decisão] }` |
| `settle` | `{ id, choice: 'new' \| 'both' \| 'old', text?, voice? }` | `{ id, choice }`. `text` corrige a redação antes de aprovar |
| `settle-all` | `{ ids }` | `{ done, left }`. `left` são as que exigem um sim individual |
| `withdraw` | `{ id }` | Deixa de valer; o histórico fica |
| `import` | `{}` | Abre a janela do Mac. `{ added, duplicates, refused: [{ ref, error }] }` |

Uma decisão em `rows`:

```js
{ id, space, area, title, decision, refused, reason, note, decided, decidedTo, recorded, author, origin, ref,
  state, replaces, replacedBy: [], settles: [], against: [], confirm, sensitive, together }
```

- `state`: `current` (vale), `proposed` (espera resposta), `conflict` (registros ambíguos, ninguém recebe), `replaced`, `withdrawn`.
- `area`: `health`, `money`, `training`, `content`, `business`, `projects`, `routine`, `general`.
- `reason` e `refused` são `null` quando não informados: a tela diz isso, sem completar.
- `sensitive` e `together` só existem em propostas. `together: true` é a única que pode entrar em "aprovar todas".
- Para aprovar uma proposta sem contradição, `choice: 'both'`. Para recusar, `'old'`. Com `against`, mostre as três opções.

Erros: `person` (falta um toque ou tecla), `recording`, `missing` (cofre não ligado), `duplicate`, `area`, `not-found`, `settled`, `conflict`,
`state`, `secret`, `contact`, `personal`, `empty`, `limit`, `cancelled`, `invalid`, `refused`, `unavailable`. As frases prontas nas duas línguas estão em
`JarvisDecisionsUI.error(r, pt)`.

**Tela atual:** `renderer/decisions-ui.js`, simples, no painel Memória. O ChatGPT faz a definitiva. Mantenha `said`, `settled`, `listed` e `error`, que o chat e a voz usam.

## Regras que a tela não muda

1. O que o fundador diz com `Decisão:` vale na hora, salvo se puder contradizer outra. Então fica como proposta, a antiga continua valendo, e a pergunta aparece.
2. O que vem de um arquivo entra sempre como proposta. O mesmo texto nunca entra duas vezes, nem depois de recusado, e nenhuma memória existente é alterada.
3. Saúde, dinheiro, contradições e itens marcados nunca são aprovados em conjunto.
4. Uma decisão passada orienta. Ela não autoriza gasto, publicação, envio, exclusão nem entrada na `main`.

## Quem recebe o quê

A porta (`cortex/gate.js`) entrega até 5 decisões que valem e tocam a pergunta, em até 1.600 caracteres (1.200 para agentes e missões).

| Leitor | Pessoais | Técnicas |
| --- | --- | --- |
| Chat, conselho | Todas as áreas | Sim |
| Voz, ao começar | As mais recentes, sem saúde e sem dinheiro | Sim |
| Pesquisa na web | Nenhuma | Sim |
| Agente ou missão | Só as áreas dele (`cortex/identity.js`), nunca saúde ou dinheiro | Sim |

A missão usa o leitor `mission` com o `id`. Objetivo e destino vêm do banco, no processo principal, e a missão precisa estar em andamento. As decisões
entram no cálculo do limite da missão, e uma busca na web que repita um trecho delas é recusada.

## Identidade e permissões (antecipado da v0.51)

- Só a página principal do app fala com o processo principal; um quadro dentro dela, não.
- Leitor, agente ou missão desconhecidos não recebem nada. Com os agentes pausados, nenhum agente recebe.
- Uma pasta só é lida ou escrita como cofre se foi escolhida na janela do Mac, se é o clone verificado do repositório privado ou se o fundador permitiu uma vez.
- Mudar uma decisão exige uma tecla ou um clique reais nos últimos 2 minutos. Por voz, exige o microfone aberto nas últimas 2 horas.

**Limites honestos:** a janela ainda guarda as outras notas pessoais e ainda faz as chamadas às IAs, até a v0.50.3. Um código malicioso dentro dela poderia agir logo
depois de um toque real, ou se passar pelo chat. As contradições são achadas por regras fixas de palavras: podem escapar algumas e haver alarme falso. A área também é
uma estimativa por palavras.

## Testes

`test/decisions.test.js` roda no `npm test`. No app real, à mão, com dados inventados: `electron test/e2e/decisions.js <pasta nova>`.
