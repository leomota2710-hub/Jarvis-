# Interrupção, eco e tempos da voz

Regras lidas em: `72b85ca`

**Quem:** Claude. **Base:** PR 49, que está sobre o PR 48 (`39b5256`). O PR 47 já está na main. Assim este commit é a pilha inteira. Entra por último.

Pedido do Leonardo em 27/12/2026, entrega B do uso diário, com as condições da revisão 6523176250 (PR 6 do `jarvis-cortex`) e as correções das revisões 6523282781, 6523490191, 6523661777 e 6524672222.

## O que muda e por quê

- **Eco pelo que estava tocando.** Antes, uma frase dele com as palavras de qualquer trecho da resposta era ignorada. Agora só conta o trecho que saía pelos alto-falantes naquele momento.
- **Nem as palavras nem o tempo provam sozinhos quem falou.** Só é eco o que repete exatamente o trecho, com três palavras ou mais e por pouco tempo. Só é pergunta, quando há semelhança, o que traz palavras novas **e** continua por mais de 800 ms seguidos (valor inicial, a conferir no Mac). O resto é "sem certeza".
- **Sem certeza, ele não responde nem descarta calado.** Na voz clássica, a resposta fica pausada e a tela pede para repetir. O que se ouve nesse silêncio é uma pessoa. Se ninguém fala em quatro segundos, ele continua.
- **Voz ao vivo.** Quando algo é ouvido enquanto ele fala, ou até 1,2 s depois, a OpenAI deixa de responder sozinha até o app conhecer as palavras. Eco, dúvida, ruído ou "para": nenhuma fala é gerada. Pergunta: uma resposta. O eco também sai da conversa. Não depende de instrução ao modelo. Depois de um eco ele fica quieto, e "continua" retoma.
- **Depois de três alarmes falsos** na mesma resposta clássica, ele avisa na tela que não ouve mais interrupções até o fim dela, e que o botão de voz o para.
- **Limite do microfone.** Vale só enquanto ele fala, tem um máximo e volta ao normal quando o Leonardo fala.
- **Não retoma sozinho.** Depois de responder a uma interrupção, só volta ao que dizia com "continua" ou parecido. **Isto troca o comportamento da v0.39.**
- **Nada atrasado, em todo o caminho.** Cada fala dele é um turno, e quem responde leva o turno junto (`opts.turn`), do chat aos agentes. Parar impede trabalho novo: antes da transcrição, da leitura do pedido, de cada ação e da chamada à IA, com a reserva devolvida. A resposta que chega depois de parar aparece como "Resposta que você interrompeu", sem voz e fora da conversa. Se foi trocada por outra pergunta falada, ou se a gravação começou, não aparece.
- **Silêncio de 1,8 s**, na voz clássica e nas interrupções, por decisão do Leonardo. Nas interrupções era 1,3 s.
- **Respostas faladas curtas**, como orientação e não como corte: até três frases, sem deixar de fora número, condição, dúvida ou aviso.
- **"Tempos da voz"**, no chat: metade e cauda (percentil 95) dos tempos, amostra, rede e o que cada interrupção foi. Só números, neste Mac, nas últimas 300 medidas. O relatório não entra na conversa que vai para a IA. O tempo com a voz do Mac é marcado como estimativa.

## Correções da revisão 6523490191

1. **Transcrição atrasada.** Cada fala ouvida por cima dele é julgada pelo próprio número, uma vez só. Se o prazo de 8 s acaba, se há erro ou se a conversa cai, aquela fala fica recusada para sempre: o texto que chega depois não entra na conversa, na memória nem na tela. A resposta, o som e as ferramentas que o serviço tenha criado para ela são cancelados, em qualquer ordem de eventos.
2. **Duas interrupções próximas.** Cada uma é julgada separadamente, também fora de ordem, e as duas juntas geram uma resposta só. Os pedaços de texto não se misturam nem aparecem antes do julgamento.
3. **Nada atrasado na conversa ao vivo.** Um resultado só é contado se ainda for a mesma conversa e a mesma vez dele. Depois de parar, falar outra coisa ou começar a gravar, a voz só fica sabendo que um pedido acabou, sem o conteúdo. Uma ferramenta que termina em outra vez não gera fala.
4. **Transcrição de uma fala antiga** que chega depois de uma nova fica no chat e não comanda nada.
5. **"Para" na voz ao vivo** cancela também a pesquisa que esperava o sim. Encerrar a conversa faz o mesmo.

Os casos estão em `test/recovered-faults.test.js` e `test/e2e/interruption.js`. Os quatro testes novos ou mudados da voz ao vivo falham com o `realtime.js` anterior.

## Correções da revisão 6523661777

1. **Uma conexão não conta nada à outra.** Cada conexão da voz ao vivo tem um número. O resultado de uma ferramenta, ou de um pedido confirmado, só vai para a conexão que o pediu. Se ela caiu ou foi trocada, o resultado é descartado e não fica guardado para a próxima. Se ele ainda quiser, pede de novo. Parar ou começar a gravar no meio de uma ferramenta tem o mesmo efeito. De uma notícia aberta, só o título segue depois de uma reconexão. Há um registro no `jarvis-cortex`.
2. **Gravação.** Uma conexão refeita durante a gravação recebe só o que foi dito desde que ela começou. Depois, a conversa anterior volta.
3. **Resposta interrompida.** O texto final dela, quando chega, aparece na tela como "Resposta interrompida", uma vez, e não durante a gravação. Não entra na conversa, no diário nem no que é reenviado, e a pergunta em andamento continua esperando a própria resposta.

Os casos novos falham com o `realtime.js` anterior. O roteiro `interruption` usa o cliente verdadeiro, com uma conexão inventada, para a resposta velha e a nova e para as ferramentas.

## Correções da revisão 6524672222

1. **Nem um aviso genérico para outra conexão.** Se a conexão que pediu caiu ou foi refeita, nada é dito à nova. O aviso "um pedido acabou" só existe dentro da mesma conexão.
2. **Encerrar a conversa cancela a pesquisa confirmada.** Vem do PR 49 e vale aqui com as mesmas provas, nas três fases. Uma conversa nova não reativa o pedido.
3. **A gravação é um limite definitivo.** Quando ela começa ou termina com a voz ao vivo aberta, a conversa ao vivo fecha e outra abre sozinha, com os componentes que já existiam (`renewLive`). A nova recebe só o que pode saber naquele momento: durante a gravação, nada de antes e nenhuma nota; depois, a conversa inteira volta. O que foi pedido antes de gravar não é entregue durante nem depois, mesmo que a gravação já tenha acabado. O resultado de um pedido do chat ainda pode aparecer na tela, como resposta interrompida, fora da gravação. O que estava pausado também não é retomado.

Isso troca a regra anterior, em que a mesma conexão continuava e só recebia um pedido para não mencionar o que sabia. **O que se nota:** uma pausa curta na voz ao vivo ao começar e ao terminar a gravação. A duração só o Mac mostra. A abertura passa pela mesma autorização de gasto de sempre. Se ela não vier, a voz fica desligada.

## Revisão 6524815488

As correções deste PR foram aceitas em `9a8093f`. Faltava a fase antes do sim, corrigida no PR 49 e trazida para cá: a pesquisa em preparo, o cartão aberto e os que esperam atrás dele terminam com a conversa, a conexão ou a gravação. O roteiro `day-answers` repete aqui a mesma matriz.

## O que não muda

Teto, preços, autorizações, design, voz escolhida, a conferência de fidelidade do PR 48, a reserva pela voz do Mac e a memória.

## Limites

- Uma frase dele, de três palavras ou mais, que repita exatamente o que ele dizia naquele instante, em menos de 800 ms, ainda passa por eco.
- Na dúvida, ele precisa repetir. Com alto-falante alto, isso pode acontecer bastante: "Tempos da voz" conta quantas vezes.
- O trecho audível é uma estimativa pela posição do áudio, não um alinhamento.
- Na voz ao vivo, falar por cima dele custa a espera da transcrição antes da resposta. Falar em silêncio não muda.
- Na voz ao vivo, duas falas próximas por cima dele esperam a transcrição das duas antes da resposta.
- Uma ação que já começou quando ele para vai até o fim: só não é lida, e a próxima não começa.
- As respostas sobre o dia (PR 49) passaram à voz de sempre, por decisão do Leonardo, e por isso também podem ser interrompidas pela fala. Se a gravação começa, a leitura pausada é descartada.
- A pausa entre trechos de uma resposta longa continua. A voz do Mac não pode ser interrompida pela fala, como antes.
- Um toque no botão de voz também conta como parar o que estava sendo pensado.
- O que a própria voz já disse em voz alta, inclusive a partir de uma ferramenta, continua na conversa e segue numa reconexão, fora da gravação.

## Provas

- **Executado por mim, no Linux:** `npm test` e `xvfb-run -a npm run test:app`. Os resultados do commit exato estão no PR. O microfone, a voz, a IA e o serviço ao vivo são inventados.
- **Roteiro `interruption`:** usa o `ask` verdadeiro com IA e e-mail demorados, parada, pergunta nova e gravação no meio.
- **Não testado:** eco, ruído, volume, velocidade e conversa ao vivo reais, e a troca de `create_response` no serviço da OpenAI. Nenhum teste pago.

## Só o Mac prova

1. Alto-falante em volume normal, resposta longa, sem falar nada: ele termina sem se interromper.
2. O mesmo, com ruído na sala.
3. Interromper com uma pergunta que repete as palavras dele: ele responde e fica quieto.
4. "Continua": retoma de onde parou. "Para": silêncio.
5. Falar com uma pausa no meio da frase: ele não corta.
6. Dez minutos de conversa ao vivo sem responder a si mesmo.
7. "Tempos da voz": anotar os números.
8. Falar baixo, e com pausas de 0,7, 1, 1,3, 1,6 e 2 segundos: até 1,6 ele espera.
9. Na voz ao vivo, falar por cima dele: uma resposta só. Se a troca não funcionar no serviço real, a voz ao vivo fica fora dos cinco dias.
