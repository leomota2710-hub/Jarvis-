Regras lidas em: 72b85caa81111f1fc7111d9c76120bf66eb80487

# Talk diz por que não iniciou

Implementação do Claude no [PR 53](https://github.com/leomota2710-hub/Jarvis-/pull/53), branch `claude/clever-mendel-eezxsm`, sobre o candidato `f10662ddba81370d8e50c18445147c0876b8782e` (`cursor/clean-publication-9fba`). O primeiro commit do PR é `742d5f15bedcf48301781d5fdca1d2a1dfa5165a`.

## O que muda e por quê

O Talk parecia não funcionar quando o motivo ficava no chat, oculto em Full View e Mini View. O aviso agora aparece junto ao botão para indicar voz ao vivo pausada, limite zerado ou ilegível, falta de permissão de áudio, microfone recusado e erros de gravação ou transcrição. O próximo toque limpa o aviso.

O botão também ficava abaixo da área visível da Mini View no candidato e no primeiro commit do PR. Ao entrar nesse modo, o canvas de fundo da tela inicial voltava a ocupar espaço no layout e sua altura crescia a cada redimensionamento em tela 2×. A correção esconde esse canvas só na Mini View e limita a altura do aviso para que textos longos possam rolar sem tirar Talk e Full da área visível. O novo roteiro `test/e2e/mini.js` verifica a janela de 280 × 360 em 1× e 2×, inclusive ao sair da Mini View e voltar a ela.

## Voz e limites

A voz ao vivo paga segue pausada. Os limites, as reservas de gasto e as permissões continuam no processo principal. O caminho existente para a voz clássica é desmarcar “Real-time voice” em Settings e tocar em Talk. Limite zero bloqueia o início. Dentro do limite, vale a autorização já configurada. Acima do teto, o app pede confirmação. A pausa da voz ao vivo bloqueia a sessão sem iniciar a voz clássica.

## Arquivos

O primeiro commit mexe em `renderer/app.js`, `renderer/index.html`, `renderer/styles.css`, `test/e2e/run.js` e `test/e2e/talk.js`. A correção da Mini View ajusta `renderer/styles.css`, registra o roteiro em `test/e2e/run.js` e acrescenta `test/e2e/mini.js`. A correção dos roteiros ajusta `test/e2e/mini.js` e `test/e2e/restart.js`. A correção da guarda muda `guard/egress.js` e `test/guard.test.js`, e o diagnóstico muda `test/e2e/engine.js`.

## Validação

- **Linux, primeiro commit do PR.** Claude executou com Node 22.24.0. `npm test` passou com 731 de 731, `npm run test:app` com 13 de 13 e `node scripts/version.js check` confirmou `0.51.2.2`. O roteiro `talk.js` falhou antes da correção inicial e passou depois.
- **Mac Intel, correção da Mini View.** macOS 13.7.5, Node 22.24.0 e Electron 45.8.2. Em sequência, `npm test` passou com 731 de 731, sem testes pulados ou cancelados. `npm run test:app` passou com 14 de 14, incluindo `mini` e `talk`. `node scripts/version.js check` confirmou `0.51.2.2` em todos os arquivos. Os três arquivos da correção foram conferidos byte a byte contra a cópia testada.
- **Interação em 1× e 2×.** Em duas idas à Mini View por densidade, Talk, Full e o aviso ficaram visíveis. Uma verificação complementar clicou nos controles por coordenadas, rolou um aviso fictício longo com a roda do mouse e confirmou a volta do fundo e do avatar ao sair da Mini View.
- **Ambiente e limites.** Os roteiros usaram perfil temporário, credenciais e microfone fictícios, renderização por software e sandbox externa do macOS, com a sandbox interna do Chromium desativada no launcher de testes. A sandbox externa bloqueou rede externa e acesso ao perfil e chaveiro pessoais. Foram feitas zero chamadas pagas. Microfone físico, voz ao vivo real e execução com a configuração nativa padrão neste Mac seguem como **não testados** nesta rodada.

## Correção dos roteiros no GitHub Actions

No commit `23487566d8be3a05a325c5df8f439b13538562b5`, `mini` e `restart` falharam no Linux. As causas estavam nos roteiros; o código do app não mudou.

- **`mini`, abertura do dia.** O perfil novo roda a animação de abertura, que esconde a linha do Talk e ignora cliques nela. Com a máquina carregada, a medição acontecia antes do fim. O roteiro agora espera `JarvisAwaken.done`.
- **`mini`, menu do Linux.** A barra de menu fica dentro da janela e deixa 333 dos 360 px. O roteiro a esconde, como no Mac, onde o menu fica fora da janela. A Mini View com menu no Linux não é coberta; o build do app é só para Mac.
- **`restart`.** O teste subia o volume antes de o ouvinte receber o primeiro trecho de áudio. Agora espera o ouvinte medir o ambiente. A falha também ocorre em `742d5f1`.

Nenhuma verificação foi alterada. **Executado pelo Claude:** Linux, Node 22.24.0, somente `mini` e `restart`, juntos, 2 de 2. **Não testado:** esses dois roteiros alterados no Mac.

## Guarda que quebrava na abertura seguinte

**Causa.** Em `guard/egress.js`, a montagem da guarda carrega as manchetes salvas (`knowNews`), e isso registra os links em `links`, declarado só depois. Com manchetes salvas, `createEgress` lançava `ReferenceError: Cannot access 'links' before initialization`. Numa pasta nova não há manchetes, e nada falhava. Pela leitura do código, tudo o que passa por `providers()` falharia nas aberturas seguintes. No CI, o que se demonstrou foi a lista de memória respondendo `unavailable`. O trecho já estava na base `cursor/clean-publication-9fba`; a `main` não tem esse arquivo.

**Correção.** `publics`, `publicText` e `links` passaram a ser declarados antes da chamada a `knowNews`. Só a ordem mudou: nenhuma regra de envio, permissão ou orçamento. `test/guard.test.js` ganhou uma regressão com uma manchete inventada.

**Autorização.** A mudança em `guard/egress.js` foi além do pedido inicial, que era só de diagnóstico. O Leonardo a autorizou formalmente em 30/12/2026, depois da [revisão do ChatGPT](https://github.com/leomota2710-hub/Jarvis-/pull/53#pullrequestreview-6567921980) no `9e4aa27`. Não é OK de merge.

**Diagnóstico.** `test/e2e/engine.js` confere `ok` e `rows` antes de ler a lista de memória e registra a exceção que o canal da memória descarta, relançando o erro. Isso fica só nesse roteiro isolado e não vai para o app.

**Resultados no `9e4aa27ab2b3129005b4c9227a1f4a869402dd6c`.**

- **Teste novo (Linux):** falhou antes da correção com o mesmo `ReferenceError` e passa depois; `test/guard.test.js`, 44 de 44.
- **GitHub Actions:** 9 de 9 verificações. `npm test` 732 de 732, sem testes pulados ou cancelados; roteiros do app, 14 de 14.
- **Motor no Mac Intel do GitHub:** quatro `ENGINE OK` (grava no Electron 39.8.10, lê duas vezes no 45.8.2 e volta ao 39.8.10), com dados fictícios. Na volta, o chaveiro pede a senha uma vez.

**Limitações.**

- O Mac do Leonardo, o microfone físico, a voz ao vivo real e o perfil real **não foram testados** neste código.
- A regressão prova que a guarda volta a ser montada com manchetes salvas. Ela não faz uma chamada de IA depois disso.
- O motor usa dados e chaves fictícios, num chaveiro criado para o teste.
- Nenhuma chamada paga.

## Pendência futura

Possível falha de reconhecimento de voz nos primeiros instantes: se uma fala de volume constante começa antes de o ouvinte receber o primeiro trecho de áudio, o volume dela vira o ruído de fundo e a interrupção não é percebida (`renderer/bargein.js`, `Ear.push`). Visto com microfone simulado; **não testado** com voz real. Fora do escopo deste PR.

## Para o revisor

Conferir a visibilidade e a rolagem da Mini View, a restauração do fundo ao sair desse modo, a preservação da pausa, dos limites e das permissões, e a ordem das declarações em `guard/egress.js`. A revisão independente deve citar o último commit publicado no PR 53.
