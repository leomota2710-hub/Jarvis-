# Talk diz por que não iniciou

Regras lidas em: `72b85caa81111f1fc7111d9c76120bf66eb80487`

**Quem:** Claude. **PR:** nenhum ainda. **Base:** candidato `f10662ddba81370d8e50c18445147c0876b8782e` (branch `cursor/clean-publication-9fba`), não a `main`.

## O que muda e por quê

O Talk parecia não funcionar: o motivo ia só para o chat, que a Full view esconde, e com limite de gasto zero a voz clássica não dizia nada.
Agora o motivo aparece junto ao botão: conversa ao vivo pausada, limite zero ou ilegível, permissão de áudio, microfone recusado e erros
de gravação ou transcrição. O aviso sai no próximo toque.

## O que não muda

A pausa da voz ao vivo (`liveHeld`), os limites, as reservas de gasto, as permissões e o processo principal. Não há troca automática para a
voz clássica.

## Voz clássica: o caminho que já existe

Em Settings, desmarcar "Real-time voice" e tocar em Talk. É paga (OpenAI). Com limite zero, não inicia. Acima do teto, pede confirmação.
**Dentro dos limites, não pergunta de novo:** o limite configurado vale como autorização. Pedir confirmação a cada início mudaria a política
financeira e depende de decisão do Leonardo.

## Arquivos

`renderer/app.js`, `renderer/index.html`, `renderer/styles.css`, `test/e2e/talk.js` (novo), `test/e2e/run.js`.

## Provas

- **Executado por mim:** Linux, Node 22.24.0. `npm test`: 731 de 731. `npm run test:app`: 13 de 13. `node scripts/version.js check`: ok.
  `talk.js` falha sem a correção e passa com ela. Dados inventados, sem rede e sem chamada paga.
- **Só lido:** as conferências de gasto no processo principal não foram tocadas.
- **Só o Mac prova:** o aviso nas duas visualizações na tela do MacBook e a recusa real de microfone pelo macOS.
- **Não rodou:** testes no Mac e a janela mini.

## Riscos e como voltar atrás

Em janela estreita o aviso ocupa espaço abaixo dos botões; mensagens longas rolam. Para voltar: reverter o commit.

## Para o revisor

Conferir: a pausa intacta, nenhum caminho novo para chamada paga e o aviso visível nas duas visualizações.
