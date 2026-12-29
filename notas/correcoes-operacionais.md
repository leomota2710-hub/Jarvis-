# Correções operacionais

Regras lidas em: `72b85caa81111f1fc7111d9c76120bf66eb80487`

**Quem:** Cursor. **PR:** 52. **Base:** `main` `72b85caa81111f1fc7111d9c76120bf66eb80487`.

## O que muda e por quê

Os roteiros do app ainda falavam com a janela como antes das quatro fases: chave na janela, cérebro e voz simulados na página, e teto zero tratado como pergunta. Com as chaves no processo principal e o limite zero bloqueando o uso pago, esses roteiros deixaram de exercitar o caminho real.

Também havia duas regressões do próprio app, aprovadas pelo Leonardo:

- Sem cérebro conectado, o chat em modo demo lia `hold.id` de um hold nulo.
- Na voz, a segunda tentativa depois de uma queda reenviava o hold já fechado da primeira. O processo principal recusava com `spend`.

Quando o limite diário ou mensal está em zero, a voz paga continua bloqueada e a voz do Mac pode ler. O app agora diz o motivo, no mesmo espírito do aviso de teto atingido. Não pergunta um sim que gastaria.

## O que não muda

- A versão continua `0.51.2.2`.
- `HANDOFF.md`, `ROADMAP.md` e `CHANGELOG.md` ficam para o commit de entrada, quando este PR chegar a vez.
- Limite zero continua bloqueando. A confirmação não libera gasto.
- A janela continua sem receber o valor das chaves.
- Hold fechado ou ausente continua recusado.
- A recuperação de memória não entra neste PR.

## Arquivos

- `renderer/app.js`
- `voice-log.js`
- `test/credential-isolation.test.js`
- `test/voice-log.test.js`
- `test/e2e/agent-tests.js`
- `test/e2e/doubtful-orders.js`
- `test/e2e/voice.js`
- `test/e2e/decisions.js`
- `test/e2e/exception.js`
- `test/e2e/sentinel.js`
- `test/e2e/try-exception.js`
- `test/e2e/try-notes.js`
- `notas/correcoes-operacionais.md`

## Provas

- **Executado por mim:** no worktree, antes deste commit, Node v22.24.0. `npm test`: 613 testes, 613 passaram, 0 falharam, 0 pulados, 0 cancelados. `npm run test:app`: 10 de 10 roteiros. O teste de fonte da voz falhou antes da troca do hold e passou depois. O roteiro `voice` falhou antes do aviso de limite zero e passou depois.
- **Só lido:** o processo principal recusa hold fechado ou ausente; `paidRoom` devolve `blocked` quando o limite diário ou mensal é zero.
- **Só o Mac prova:** voz, microfone e funções nativas no Mac do Leonardo, com dados inventados. O roteiro local usou OpenAI inventada e a voz do Mac simulada no roteiro.
- **Não rodou:** chamadas pagas; `npm run agents:record`; `npm run notes:try -- voice`; CI deste commit, até o push.

## Riscos e como voltar atrás

O aviso de limite zero aparece uma vez por dia, como o aviso de teto. A voz do Mac continua lendo. Para voltar, reverter este commit na branch. A `main` não muda.

## Para o revisor

Conferir o commit deste PR depois do push.

- Chat sem chave responde em modo demo.
- A segunda tentativa da voz usa o hold novo.
- Limite zero bloqueia a voz paga, avisa e não pergunta.
- Os dez roteiros do app passam.
- A janela não guarda o valor da chave inventada.

## Reserva ligada à operação e ao custo

Uma reserva aberta autorizava qualquer chamada paga, de novo, enquanto o hold existisse. Agora a reserva nomeia a operação e o valor. Cada operação nomeada vale uma vez. Um valor diferente do reservado é recusado. A reserva de missão em US$ 0 continua abrindo `claude` ou `brain`, uma vez, e não compra outra chamada. A leitura de vídeo pode usar `claude` e `transcribe` no mesmo hold, porque as duas operações foram nomeadas juntas.

O teste novo em `test/credential-isolation.test.js` falhou antes desta correção e passou depois, junto com `test/budget-control.test.js`, `test/security-stability.test.js` e `test/task-scheduling.test.js`.

## Voz ao vivo confere o orçamento de novo

A abertura da sessão já lia o limite. A resposta SDP e a resposta seguinte não liam de novo. Agora cada um desses passos confere autorização e orçamento no processo principal. Se o limite estiver bloqueado, a sessão para e nenhum pedido novo sai.

O teste novo em `test/budget-control.test.js` falhou antes e passou depois. `test/realtime.test.js` e `test/realtime-tools.test.js` também passaram.

## Duas chaves diferentes não se apagam

Se o cofre e o Local Storage têm valores diferentes, a migração não escolhe sozinha. Os dois valores ficam. A integração afetada fica bloqueada. O Mac pergunta se fica a chave do cofre ou a cópia local antiga, sem mostrar o valor. Sem essa escolha, nada é sobrescrito.

O teste novo em `test/credential-isolation.test.js` falhou antes e passou depois. A suíte de credenciais passou.

## Frases adiadas não autorizam começar agora

Estas frases deixam de ser autorização imediata: “não agora”, “not now”, “quando eu confirmar”, “daqui a pouco”, “na próxima semana” e “amanhã, quando puder”. “Pesquise o clima de amanhã” continua imediata, porque a data é o assunto. Não há agendador novo. Nada é guardado para disparar depois.

O teste novo em `test/task-scheduling.test.js` falhou antes e passou depois.

## Roteiros do app no processo principal

Cortex, Decisions, Doubtful Orders, Exception e Voice passam a usar um cofre fictício só no ambiente de teste, como o roteiro de aprovação já fazia. A segurança de produção não muda. As afirmações dos roteiros ficam.

No Mac, os cinco roteiros passaram depois desta correção. O CI do Linux ainda não rodou neste commit.

## Provas desta rodada

- **Executado por mim:** Node v22.24.0. `npm test`: 617 testes, 617 passaram, 0 falharam, 0 pulados, 0 cancelados. `npm run test:app`: 10 de 10 roteiros, no Mac, com dados inventados.
- **Não rodou:** CI deste commit, até o push; microfone e voz reais no Mac do Leonardo; chamadas pagas.

## Reserva de US$ 0 ligada à missão ou ao trabalho

Uma reserva de US$ 0 autorizava `claude` ou `brain` sem missão e sem trabalho no processo principal. Agora essa reserva só abre se a missão em curso já reservou o custo, ou se o trabalho do agente já tem a sua reserva, com o mesmo `runToken`. Uma reserva genérica de US$ 0 é recusada. A conferência se repete no uso.

O teste novo em `test/credential-isolation.test.js` falhou antes e passou depois.

## A escolha de uma chave não descarta a outra

Se uma chave conflita e outra existe só no Local Storage, a escolha do conflito não bastava. A segunda chave não ia para o cofre, e a migração mesmo assim podia devolver sucesso. Agora cada chave restante é gravada e conferida no cofre antes do sucesso. Sem essa confirmação, a cópia local fica.

O teste novo em `test/credential-isolation.test.js` falhou antes e passou depois.

## Voz ao vivo paga pausada

`buildSessionConfig` deixa `create_response` ligado no VAD do servidor e no VAD semântico, e a transcrição de entrada também fica ligada. O servidor pode responder e transcrever, e isso pode gerar cobrança, sem a conferência que o app faz antes de um `response.create` pedido por ele. Não há, neste caminho, uma autorização anterior a cada transcrição: o áudio já chega ao provedor. Por isso a voz ao vivo paga fica pausada. O processo principal não abre a sessão. O app diz o motivo. O chat e a leitura em voz continuam. A pausa não pede uma decisão nova de arquitetura: o pedido autorizou pausar o modo pago afetado.

O teste novo em `test/budget-control.test.js` falhou antes e passou depois.

## Provas desta correção final

- **Executado por mim:** Node v22.24.0, no código de `9cabf9054280ce65f34e656e1d7d2aaecc71486d`. `npm test`: 620 testes, 620 passaram, 0 falharam, 0 pulados, 0 cancelados. `npm run test:app`: 10 de 10 roteiros, no Mac, com dados inventados. Os três testes novos falharam antes da correção correspondente e passaram depois.
- **Não rodou:** CI deste commit, até o push; microfone e voz reais no Mac do Leonardo; chamadas pagas.

## Uma reserva autoriza uma chamada

Duas reservas de US$ 0, distintas, ligadas à mesma missão e à mesma reserva em curso, ainda podiam autorizar duas chamadas simuladas. O mesmo valia para dois holds do mesmo trabalho de agente.

Agora cada reserva efetiva autoriza uma vez. Na missão, uma reserva nova só existe quando `inFlight` volta a zero e o passo seguinte grava um custo novo. No trabalho do agente, a reserva do `core-start` autoriza uma vez. Um hold antigo não usa a reserva seguinte.

O teste novo em `test/credential-isolation.test.js` falhou antes e passou depois. A correção coube no caminho atual da reserva. Não foi preciso pausar as missões pagas.

## Provas desta correção

- **Executado por mim:** Node v22.24.0, no código de `d9c560b4a79eb0d48d7567554b96148e4e290264`. `npm test`: 621 testes, 621 passaram, 0 falharam, 0 pulados, 0 cancelados. `npm run test:app`: 10 de 10 roteiros, no Mac, com dados inventados. O teste novo falhou antes e passou depois. A inspeção do diff não achou chave, senha nem dado pessoal.
- **Não rodou:** CI deste commit, até o push; microfone e voz reais no Mac do Leonardo; chamadas pagas.
