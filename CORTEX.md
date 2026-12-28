# Cortex: contrato da fundação (v0.49.0)

Para quem mexe no código ou escreve no cofre técnico. Só informações técnicas: este repositório é público.

## Os três lugares

| Lugar | O que guarda | Quem lê |
| --- | --- | --- |
| `jarvis-memory` (privado, já existe) | Memória pessoal | O JARVIS. ChatGPT e Claude Code não recebem acesso |
| `jarvis-cortex` (privado, opcional) | Decisões, passagens de trabalho, aprendizados técnicos | JARVIS, ChatGPT e Claude Code |
| Este repositório (público) | Código e versões | Todos |

O `memory-v1.sqlite` tem dados originais, que não existem em mais nenhum lugar. Ele nunca é um índice que se possa refazer.
A fundação não cria nenhum arquivo de índice: a busca é feita na hora, na memória do app.

## A porta única: `cortex/gate.js`

Fica no processo principal. Todo trecho de nota que vai para uma IA passa por `jarvisAPI.cortex.context`:

```js
await jarvisAPI.cortex.context({ reader, query, agent, vaultPath })
// { ok: true, notes: [{ path, text, kind }], chars, estTokens }
// { ok: false, error: 'refused' | 'unavailable', notes: [] }
```

| `reader` | Recebe | Limite de caracteres |
| --- | --- | --- |
| `chat` | Um resumo do perfil e as notas que a pergunta toca; diário e briefing completos só quando ela é sobre a vida do usuário; memórias aprovadas; registros técnicos ligados à pergunta | 22.000 |
| `council` | O mesmo, sem as memórias locais | 14.000 |
| `research` | Só notas muito próximas do tema e registros técnicos | 6.000 |
| `voice` | Perfil, briefing, decisões e o que o usuário contou sobre si | 9.000 |
| `agent` | Só as notas da lista daquele agente e as entregas anteriores dele. `Builder` e `Senior Dev` também leem o cofre técnico | 6.000 |

A v0.50.0 acrescenta o leitor `mission` e as decisões do fundador a cada leitor: veja `DECISIONS.md`.
O leitor `mission` também recebe, em até 900 caracteres, as memórias locais aprovadas e os objetivos que tocam o objetivo da missão, para a recomendação servir ao fundador. Vale para qualquer agente. Nunca vai o que fala de saúde ou dinheiro (`privacyOf`), nem nota do cofre. O texto entra marcado como informação, e uma busca que repita um trecho dele é recusada.

Regras:

1. Quem não está na lista não recebe nada. Um agente novo começa sem acesso a nenhuma nota.
2. As permissões ficam no código (`GRANTS`, `READERS`). Nenhuma nota nem resposta de IA pode mudá-las.
3. No modo de gravação, a resposta é sempre vazia, mesmo se a gravação começar no meio da leitura.
4. Notas são dados. `renderer/brain.js` já as entrega à IA marcadas como conteúdo, não como ordens.
5. Nenhum arquivo do `renderer` escolhe notas por conta própria: `test/cortex.test.js` falha se isso voltar.

**Até onde a porta protege hoje:** desde a v0.50.0, o processo principal confere o agente, a missão, a pasta do cofre e a presença de uma pessoa
(`cortex/identity.js`), e pergunta pelo Mac antes de uma mudança sensível (`cortex/confirm.js`). A janela não carrega mais as notas (`PERSONAL-NOTES.md`), mas ainda chama as IAs, então isso não basta contra um código malicioso dentro
dela.

`jarvisAPI.cortex.status()` serve aos painéis: diz se o cofre técnico está ligado, quantos registros valem, quantos são propostas,
os conflitos, quantos arquivos estão sem etiqueta e as últimas 50 leituras (quem, quando, quais notas, quantos caracteres). O
conteúdo não é guardado nesse registro, que some ao fechar o app.

## Um registro técnico

Um arquivo por registro, em `<tipo>/<id>.md`:

```
---
id: 20261226-claude-0a1b2c3d
space: technical
type: handoffs
author: claude
origin: de onde veio
date: 2026-12-26
state: approved
replaces: 20261225-chatgpt-9f8e7d6c
ref: v0.49.0
---

# Título

Texto.
```

- `id`: data, autor e 8 caracteres hexadecimais aleatórios.
- `type`: `decisions`, `handoffs`, `missions`, `learnings`, `architecture`, `contracts`, `agents`, `testing`, `incidents`, `integrations`, `reviews`, `experiments`, `playbooks`, `metrics`.
- `author`: `jarvis`, `claude`, `chatgpt`, `leonardo`. É uma declaração de quem escreve; a prova é o autor do commit.
- `state`: `approved`, `proposed` ou `withdrawn`. Uma proposta aparece no painel, mas não vai para as IAs.
- `replaces` e `ref` são opcionais. Os outros campos são obrigatórios.

**Sem etiqueta completa, o arquivo conta como pessoal:** é contado, e ninguém recebe o texto.

**Corrigir:** nunca edite um registro. Crie outro com `replaces`. O antigo continua no histórico e sai do contexto das IAs. Duas
correções do mesmo registro, dois arquivos com o mesmo `id` ou registros que se substituem em círculo são ambíguos: nenhum deles, nem o que
vem depois deles, chega às IAs. O `status()` mostra o conflito (`conflicts`, `held`) para uma pessoa decidir. Para resolver, crie um registro
`state: withdrawn` com `replaces` apontando para o lado que sai.

**Apagar de verdade** algo sensível gravado por engano: apagar o arquivo não basta, porque o Git guarda o histórico. Troque
primeiro a senha ou chave, se for uma. Depois é preciso reescrever o histórico do repositório privado, só com autorização do fundador.

**O filtro de escrita** do JARVIS recusa chaves, e-mails, telefones e frases da Ficha e do perfil. Ele reduz o risco e não prova
nada. Por isso os cofres são separados.

## Ligar o cofre técnico num Mac

O modelo do repositório está em `cortex-template/`. `npm run cortex` baixa o repositório privado para `~/jarvis-cortex` e completa o perfil local,
guardando uma cópia do anterior. À mão: no `~/.config/jarvis/profile.json`, `cortexRemote` recebe o endereço
do repositório privado e `cortexPath`, a pasta do clone. O app só aceita um repositório chamado `jarvis-cortex` e igual ao
endereço autorizado. Antes de cada envio, ele olha o repositório como um estranho, sem senha: só envia se a resposta for "não encontrado".
Se estiver público, ou se não der para saber, os registros ficam só no Mac. Sem essa configuração, o app funciona como antes, sem cofre técnico.

"Sync memory" sincroniza os dois cofres. Escrever `Cortex: <texto>` no chat deixa um registro do fundador para as duas IAs.

## O que ainda não existe

- A janela não carrega mais as notas desde a v0.51.2 (`PERSONAL-NOTES.md`), mas ainda chama as IAs, e por isso recebe os trechos que a porta escolhe. Isso muda na v0.51.3.
- Lista semanal e histórico de versões das memórias: v0.51.1. Agente Memória: v0.51.6.
- A troca entre Claude e JARVIS foi testada com dados inventados e com o repositório privado real, em Linux. No Mac do fundador, o recado escrito no chat chegou ao repositório privado.
