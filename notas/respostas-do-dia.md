# Respostas sobre o dia (entrega A do uso diário)

Regras lidas em: `8d20597`

**Quem:** Claude. **PR:** este. **Base:** `68c76f9` (PR 47, v0.51.2.2). Entra depois dos PRs 47 e 48. A versão será definida no último commit.

## O que muda e por quê

Perguntas comuns iam para uma IA que não recebia a agenda nem o Garmin, ou terminavam em "Aberto, senhor".

- **Agenda, próximo compromisso, sono, recuperação, treino de hoje, chuva (também por período) e e-mail** são respondidos na hora, com os dados do próprio Leonardo e sem chamar uma IA (`renderer/dayanswers.js`). Só valem perguntas inteiras e conhecidas: uma frase que diz algo a mais segue o caminho de antes. A tela mostra a fonte, e uma leitura antiga, parcial ou que falhou é dita como tal.
- **"E por que isso?"**, logo depois de uma resposta sobre o sono, mostra o que foge do normal nos dados do Garmin. É medida do relógio, não diagnóstico.
- **"Procura na internet ..."** pesquisa e responde com fontes. Antes só abria o Google. Vai só a pergunta: sem notas, memórias nem a conversa. Se a frase fala dele ("meu", "minha", e-mail, número longo), um cartão mostra as palavras exatas e espera o sim. Sem IA conectada, continua abrindo o Google.
- **Preço, cotação e resultado de jogo** viram uma oferta de pesquisa, em um cartão. Nada é pesquisado nem gasto antes do sim.
- **"Lembra que eu prefiro ..."** vira uma memória à espera de aprovação. Antes virava tarefa. Vale também com as sugestões automáticas desligadas, porque ele pediu.
- **"Lembra que ... amanhã"** passa a guardar a data: o "ã" no fim da palavra impedia.

## Privacidade

- Na tela: títulos, remetentes, assuntos e números. Em voz alta: quantidades, horários, previsão e os números do Garmin, que na voz natural vão para a OpenAI. Nunca títulos, remetentes ou assuntos.
- Na conversa guardada, que depois vai para a IA, fica só uma linha neutra. A pergunta dele fica como foi escrita.
- Durante a gravação (Showcase) nada disso responde: vale o caminho de antes.

## Condições da revisão 6523176250 (jarvis-cortex, PR 6)

Atendidas aqui: data, origem, estado e fuso; pesquisa só pedida e sem contexto pessoal; preferência como proposta; continuação da conversa com contexto local, por cinco minutos e só se a última resposta foi sobre aquilo.

## O que não muda

Visual, limites de gasto, aprovações, ordens aos agentes, painéis e a pesquisa com "pesquisa ...". A pesquisa automática na internet continua sem existir.

## Arquivos

`renderer/dayanswers.js` (novo), `renderer/app.js`, `renderer/intents.js`, `renderer/index.html`, `mnemonic-store.js`, `test/dayanswers.test.js`, `test/e2e/day-answers.js`, `test/e2e/run.js`.

## Provas

- **Executado por mim, no Linux, com dados inventados:** `npm test` e `npm run test:app`. Os resultados do commit exato estão no PR.
- **Só o Mac prova:** Garmin, Google Calendar, Gmail e previsão verdadeiros; as perguntas faladas, porque a transcrição pode mudar a frase; a pesquisa real, que é paga.
- **Não rodou:** nenhum teste pago.

## Limites

- A conversa ao vivo não passa por aqui: ela tem ferramentas próprias e ainda não lê a agenda. "Procura na internet" e "lembra que eu prefiro" valem nela também.
- Um lembrete que se repete aparece só no próximo dia em que toca.
- O dia é o do relógio do Mac, em qualquer fuso.
- O filtro da pesquisa é por palavras: um nome próprio de alguém conhecido não é reconhecido como pessoal.
- Outra forma de perguntar, fora das conhecidas, continua indo para a IA sem os dados.

## Riscos e como voltar atrás

O risco é responder a uma frase que queria outra coisa. Por isso a leitura exige a frase inteira. Reverter o PR devolve o caminho anterior, sem migração de dados.

## Para o revisor

1. Alguma frase comum é tomada por pergunta do dia sem ser?
2. Algum título, remetente, assunto ou número chega ao histórico, ao diário ou a uma IA?
3. Uma fonte que falhou é sempre dita como falha, e não como "nada marcado"?
4. A memória pedida com as sugestões desligadas (`asked`) é aceitável, já que só cria um item à espera de aprovação?
5. Algo que antes funcionava deixou de funcionar ou passou a gastar sem ele pedir?
