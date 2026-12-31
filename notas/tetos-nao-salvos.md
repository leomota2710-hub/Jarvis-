# Ficha: teto não salvo parecia salvo

Regras lidas em: `4da0455bdd688588291d1389cd94f94b9ae7850d`

**Quem:** Claude. **Base:** `4da0455` (v0.51.2.4).

## O que muda e por quê

Relato de uso: depois de "Save ceilings", sair da Ficha e voltar, os dois tetos estavam em zero.

**Reproduzido** no app real, com perfil novo e valores inventados: aumentar um teto abre uma pergunta nativa do Mac, com "No / Não" como botão padrão. Sem "Allow / Permitir", nada é gravado, mas os campos continuavam mostrando o que foi digitado, com o aviso genérico "Not authorized.". Ao voltar, apareciam os zeros. Com "Allow / Permitir", os valores são gravados e sobrevivem ao reinício.

A gravação, o IPC e o banco não têm defeito nesse caminho. O defeito é da tela (`renderer/hq.js`). Não há como saber, de fora, se foi isso que aconteceu no uso real: falta confirmar no Mac dele.

Correção: quando o salvamento falha, os campos voltam aos valores em vigor e o aviso diz que nada foi salvo, o que continua valendo e, se foi recusa, que é preciso escolher "Allow / Permitir".

## O que não muda

A pergunta do Mac, o botão padrão, as regras de bloqueio por zero, o banco e a versão.

## Arquivos

`renderer/hq.js`, `test/e2e/ceilings.js` (novo), `test/e2e/run.js`, esta nota.

## Provas

- **Executado por mim (Mac Intel, Node 26.15.1), sem rede paga:**
  - `test/e2e/ceilings.js`: falha sem a correção (o aviso era "Not authorized.") e passa com ela, em três aberturas do app.
  - `npm run test:app`: 15/15.
  - Unitários: 728/728 sem `test/app-run.test.js`; desse arquivo, 5 passaram.
  - `node scripts/version.js check`: conferido.
  - Os unitários acima são do commit `1eb32bd`. Depois do ajuste do campo vazio rodei de novo `ceilings.js`, `test:app` (15/15) e os unitários de docs, company, guard, budget-control e design (70/70).
- **Não rodou:** o teste "npm test fails when a test is skipped, left as todo or cancelled..." de `test/app-run.test.js` trava nesta máquina (o caso do teste cancelado não termina), e por isso `npm test` inteiro não terminou aqui. Há processos antigos, anteriores a esta branch, parados no mesmo ponto.
- **Só o Mac prova:** salvar um teto na Ficha, responder a pergunta real e reabrir o app.

## Riscos e como voltar atrás

Mudança só na tela. Para voltar, reverter o PR.

## Para o revisor

- Uma recusa nunca grava, e zero continua bloqueando (`company-task-start` responde `blocked`).
- Campo apagado ou ilegível era salvo como zero, com "Ceilings saved.". Agora nada é gravado e a tela pede os dois números; bloquear continua sendo digitar 0.
