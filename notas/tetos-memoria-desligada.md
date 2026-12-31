# Ficha: memória desligada travava os tetos

Regras lidas em: `75d56376db0af35a89c7854befbbf0e7d8c03cd6`

**Quem:** Claude. **Base:** `75d5637` (v0.51.2.4).

## O que muda e por quê

Relato de uso depois do PR 55: ao mudar o teto de 0 para um valor, aparecia "Ceilings NOT saved", sem motivo, e a pergunta do Mac não abria.

**Reproduzido:** com a gravação de memória desligada em Settings, a tela (`renderer/app.js`) recusava todo salvamento da Ficha, inclusive os tetos, sem código de erro. O PR 55 não cobria esse caso porque o perfil de teste tinha as duas ligadas. É provável que seja a causa do relato original; falta confirmar no Mac dele.

Correção: salvar só `ceiling` e `dailyCeiling` não depende da gravação de memória. Com a leitura do cofre desligada a Ficha nem abre, e isso não mudou. As outras gravações da Ficha continuam bloqueadas e agora dizem o motivo.

## O que não muda

Aumentar um teto continua exigindo a pergunta do Mac. Zero continua bloqueando. O modo de apresentação continua sem salvar nada.

## Arquivos

`renderer/app.js`, `renderer/hq.js`, `test/e2e/ceilings.js`, esta nota.

## Provas

- **Executado por mim (Mac Intel):** `test/e2e/ceilings.js` falha sem a correção e passa com ela; `npm run test:app`; unitários sem `test/app-run.test.js`, que trava nesta máquina.
- **Só o Mac prova:** salvar o teto no app real dele.

## Riscos e como voltar atrás

Mudança só na tela. Para voltar, reverter o PR.
