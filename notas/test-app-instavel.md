# Instabilidade do `npm run test:app` no Mac Intel

Regras lidas em: `6ae828a`

**Quem:** Claude. **PR:** 57. **Base:** `75d5637`, depois juntadas a `main` `f4ee93d` (PR 56) e `6ae828a`.

## O que muda e por quê

Os roteiros abriam o app de verdade e deixavam duas coisas passarem:

1. Com a máquina carregada, a primeira página leva mais de 20 s e `slow-start.js` abre o aviso "O JARVIS está demorando para abrir".
2. Nos roteiros sem resposta para essa janela, ela ia para a tela. No macOS, sem janela-mãe, o processo principal fica em `-[NSAlert runModal]` até alguém clicar: sem saída e sem temporizadores, inclusive o limite de 90 s.

No `memory-review`, o aviso caía no diálogo falso do próprio roteiro: ele contava 2 perguntas em vez de 1 (linha 34) e respondia "Tentar de novo", que recarrega a janela. É defeito do teste.

Correção, só em `test/`:

- `test/helpers/harness.js`, carregado antes de cada roteiro: o aviso de demora é respondido com "Esperar" e anotado no log. Outra janela sem resposta faz o roteiro falhar com o nome dela. O log guarda quando a página carregou.
- `test/e2e/run.js`: roda metade dos threads por vez (4 no Mac Intel). `APP_PARALLEL` muda o número.

## O que não muda

Nenhum arquivo do app. Nenhuma verificação dos roteiros.

## Arquivos

`test/helpers/harness.js` (novo), `test/e2e/run.js`, `test/e2e/ceilings.js`, `test/e2e/restart.js`, `test/app-run.test.js`.

## Provas

**Executado por mim, no Mac Intel i5-8259U:**

- Aviso forçado (1 ms), sem a correção: `memory-review` falhou com `2 !== 1`, a mesma mensagem das duas falhas guardadas (candidato e `main`).
- Aviso forçado, sem a correção: `sample` do processo mostrou `-[NSAlert runModal]`, e um temporizador de 5 s parou de disparar até a janela ser fechada.
- Rodadas com a correção:

| Em paralelo | Commit | Passaram | Tempo | Carga máxima | Maior 1ª carga | Aviso de demora |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | `d394c7e` | 15/15 | 67 s | 132 | 24,7 s | 1 roteiro (`decisions`) |
| 4 | `5e1d08d` | 15/15 | 114 s | 30 | 4,8 s | nenhum |
| 2 | `5e1d08d` | 15/15 | 133 s | 9 | 2,4 s | nenhum |

- `node --test` dos testes de `test/app-run.test.js` ligados a esta mudança: passaram.
- GitHub em `5e1d08d` (Node 22): `test`, `app`, `resultado` e os do Mac verdes.

**Não demonstrado:** o travamento original de `agent-tests`, `exception` e `voice` não foi capturado ao vivo. A ligação vem de: os três deixavam a janela ir para a tela, e o mecanismo foi reproduzido com `exception` e `voice`. `mini`, `talk` e `doubtful-orders` tinham o mesmo risco.

**Não rodou:**

- As rodadas seguidas: a série foi parada a pedido do Leonardo na rodada com 8. As 15 rodadas planejadas depois da junção com a `main` não foram concluídas: a de 8 não conta, nem as seguintes. Há uma rodada completa com 15, uma com 4 e uma com 2.
- `test/app-run.test.js` inteiro nesta máquina: com Node 26 fica preso no arquivo de exemplo `cancelled.js`. Já havia um processo igual parado há 4 dias, anterior a este PR. No GitHub, com Node 22, passa.

## Correções da revisão independente (NO-GO em `aa95a5b`)

- **Bloqueador:** `APP_PARALLEL` negativo ou fracionário criava zero trabalhadores e o comando saía com sucesso sem testar. Agora só vale inteiro a partir de 1 (vazio é o mesmo que não definido); o resto sai com erro antes de abrir o app. Antes do veredito, cada roteiro esperado precisa ter exatamente um resultado.
- **Ressalva:** as fases que `ceilings.js` e `restart.js` abrem não carregavam o harness. Agora carregam, e cada fase só vale se o log mostrar que carregou.
- **Nenhuma verificação saiu dos roteiros.**

**Executado (Linux, Node 22, sem custo):** `npm test` 739/739; `xvfb-run -a npm run test:app` 15/15, com o harness no log das 4 fases de `ceilings` e das 3 de `restart`; `node scripts/version.js check`; `APP_PARALLEL` -1, 0,5, 0 e `abc` saem com erro. Os três testes novos falham sobre `aa95a5b`.

**Não testado no Mac neste commit:** a rodada completa dos 15 roteiros no Mac Intel, pedida pela revisão. As rodadas da tabela acima são de commits anteriores. O CI em macos-15-intel não roda os 15 roteiros. Para rodar, na pasta do repositório neste commit:

```bash
npm ci && npm run test:app
```

## Riscos e como voltar atrás

A rodada com 4 leva quase o dobro do tempo da rodada com 15. Voltar atrás: reverter o PR.

Fora deste PR, no app: a janela do aviso congela o processo principal no macOS enquanto está aberta.

## Para o revisor

Conferir que nenhum roteiro perdeu verificação e que o aviso do app continua coberto por `test/start.test.js`, que este PR não toca.
