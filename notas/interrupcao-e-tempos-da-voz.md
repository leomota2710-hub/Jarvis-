# Interrupção, eco e tempos da voz

Regras lidas em: `8d20597`

**Quem:** Claude. **Base:** `e0eea9c`, do PR 48, porque os dois mexem na leitura em voz alta. Entra depois dele.

Pedido do Leonardo em 27/12/2026, entrega B do uso diário, com as condições da revisão 6523176250 do ChatGPT (PR 6 do `jarvis-cortex`).

## O que muda e por quê

- **Eco pelo que estava tocando.** Antes, uma frase dele com as mesmas palavras de qualquer trecho da resposta era tratada como eco e ignorada. Agora só conta o trecho que saía pelos alto-falantes naquele momento.
- **Eco pela duração.** Na voz clássica, o JARVIS se cala assim que percebe uma voz, e o eco acaba junto. Uma voz que continua por mais de 800 ms é de uma pessoa, sejam quais forem as palavras. O valor é inicial, a conferir no Mac.
- **Limite do microfone.** Depois de um alarme falso, ele exigia uma voz cada vez mais alta, também em silêncio. Agora isso vale só enquanto ele fala, tem um máximo e volta ao normal quando o Leonardo fala.
- **Não retoma sozinho.** Depois de responder a uma interrupção, ele fica quieto. Só volta ao que dizia com "continua", "volta" ou parecido, e a tela avisa por seis segundos. Depois de "para", nunca. **Isto troca o comportamento da v0.39**, em que ele retomava sozinho.
- **Nada atrasado.** Se ele for parado enquanto transcreve, nada é perguntado. Se for parado enquanto pensa, a resposta fica na tela e não é lida.
- **Mais rápido na voz clássica.** Espera 1,3 s de silêncio, e não 1,8 s. É o mesmo tempo já usado quando o Leonardo fala por cima dele. A resposta falada é pedida em até três frases curtas, sem cortar número, condição, dúvida nem aviso. Sem chamada a mais.
- **"Tempos da voz"**, no chat: mostra a metade e a cauda (percentil 95) dos tempos, a amostra, a rede e o que cada interrupção foi. Guarda só números, neste Mac, nas últimas 300 medidas.

## O que não muda

Teto, preços, autorizações, design, voz escolhida, verificação da leitura e a reserva pela voz do Mac, que continua dita na tela.

## Limites

- Na **voz ao vivo** só dá para usar o trecho que estava tocando, por estimativa. A duração não serve, porque a OpenAI decide quando a frase acabou. O tempo mostrado conta a partir dessa decisão.
- Uma frase curta, de menos de 800 ms, que repita exatamente o que ele dizia naquele instante ainda passa por eco.
- Uma fala dele com pausa maior que 1,3 s pode ser cortada. Se acontecer no Mac, o valor sobe.
- A pausa entre trechos de uma resposta longa continua. Preparar o trecho seguinte antes mexe na leitura do PR 48 e pode gastar com texto que ele não vai ouvir.
- A voz do Mac não pode ser interrompida pela fala, como antes.

## Provas

- **Executado por mim, no Linux:** `npm test`, 619 de 619; `xvfb-run -a npm run test:app`, 11 de 11, com o roteiro novo `interruption`. O microfone, a voz e a IA são inventados.
- **Teste que falha antes:** com o código anterior, o primeiro caso de `interruption` falha: a pergunta que repete as palavras dele é ignorada.
- **Não testado:** eco, ruído, volume, velocidade e conversa ao vivo reais. Nenhum teste pago.

## Só o Mac prova

1. Alto-falante em volume normal, resposta longa, sem falar nada: ele termina sem se interromper.
2. O mesmo, com ruído na sala.
3. Interromper com uma pergunta que repete as palavras dele: ele responde e fica quieto.
4. "Continua": retoma de onde parou. "Para": silêncio.
5. Falar com uma pausa no meio da frase: ele não corta.
6. Dez minutos de conversa ao vivo sem responder a si mesmo.
7. "Tempos da voz": anotar os números.

## Junto com a entrega A

Juntei este PR com o PR 49 (`bc2c129`) em uma cópia local: 637 testes e 12 roteiros passaram. O único conflito é a lista de roteiros em `test/e2e/run.js`, onde ficam os dois.
