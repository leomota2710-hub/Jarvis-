# Ficha: memória desligada travava os tetos

Regras lidas em: `75d56376db0af35a89c7854befbbf0e7d8c03cd6`

**Quem:** Claude. **Base:** `75d5637` (v0.51.2.4).

## O que muda e por quê

Relato de uso depois do PR 55: ao mudar o teto de 0 para um valor, aparecia "Ceilings NOT saved", sem motivo, e a pergunta do Mac não abria.

**Reproduzido:** com a gravação de memória desligada em Settings, a tela (`renderer/app.js`) recusava todo salvamento da Ficha, inclusive os tetos, sem código de erro. O PR 55 não cobria esse caso porque o perfil de teste tinha as duas ligadas. É provável que seja a causa do relato original; falta confirmar no Mac dele.

Correção: salvar só `ceiling` e `dailyCeiling` não depende da gravação de memória. Com a leitura do cofre desligada a Ficha nem abre, e isso não mudou. As outras gravações da Ficha continuam bloqueadas e agora dizem o motivo.

## Correções da revisão independente

[Parecer](https://github.com/leomota2710-hub/Jarvis-/pull/56#pullrequestreview-6573900945) sobre `f0b74ba`, veredito NO-GO.

- **P1:** a exceção aceitava objeto vazio ou parcial. Agora exige um objeto simples com exatamente `ceiling` e `dailyCeiling`, números de 0 a 1000.
- **P2:** a validação do próprio formulário HTML impedia o aviso, e os campos voltavam ao valor de quando a tela foi desenhada. Agora a tela valida e explica, relê os limites depois de uma falha e, se não conseguir ler, não afirma nenhum valor. Um segundo clique com a pergunta aberta é ignorado.

## Segunda revisão

[Parecer](https://github.com/leomota2710-hub/Jarvis-/pull/56#pullrequestreview-6573985019) sobre `f4c2a06`, dois casos residuais.

- **P1:** propriedades não enumeráveis passavam e sumiam na cópia para o processo principal. Agora são recusadas, e o que segue pela exceção é um objeto novo com os dois valores conferidos.
- **P2:** o aviso e os campos vinham de leituras diferentes. Agora uma só leitura preenche os dois; outras leituras esperam, o botão fica protegido até o fim, e uma leitura posterior atualiza o aviso junto (ou retira os valores, se falhar).

Regressões em `ceilings.js`. Com o `hq.js` anterior falha em "no other read while the screen is put right"; com só o `app.js` anterior, no payload não enumerável.

## O que não muda

`main.js`, `guard/` e o banco. Aumentar um teto continua exigindo a pergunta do Mac. Zero continua bloqueando.

## Arquivos

`renderer/app.js`, `renderer/hq.js`, `test/e2e/ceilings.js`, esta nota.

## Provas

- **Executado por mim (Mac Intel, Node 26.15.1), sem chamada paga:**
  - `test/e2e/ceilings.js`, quatro aberturas do app: passa. Com o `hq.js` antigo falha na entrada ilegível; com só o `app.js` antigo falha no payload `{}`.
  - `npm run test:app`: 15/15.
  - Unitários sem `test/app-run.test.js`: 728/728. Esse arquivo trava nesta máquina; a CI roda `npm test` inteiro.
  - `node scripts/version.js check`: conferido.
- **O roteiro cobre:** Settings real para desligar e religar memória e cofre; teclado real para entradas ilegíveis; reinício com tetos positivos salvos com a gravação desligada; recusa; limites alterados durante a pergunta; leitura indisponível; payloads vazios, parciais e extras; outras gravações da Ficha sem mudança no banco; apresentação.
- **Simulado:** a resposta da pergunta do Mac (`dialog.showMessageBox`), o chaveiro (`safeStorage`), a falha de leitura e o modo de apresentação.
- **Só o Mac prova:** o clique na pergunta real e a persistência no perfil dele.

## Riscos e como voltar atrás

Mudança só na tela. Para voltar, reverter o PR.

## Para o revisor

Conferir os dois casos residuais no commit informado no PR.
