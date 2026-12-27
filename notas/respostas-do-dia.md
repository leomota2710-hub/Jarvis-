# Respostas sobre o dia (entrega A do uso diário)

Regras lidas em: `8d20597`

**Quem:** Claude. **PR:** este. **Base:** `f2e2bd7` (PR 48, sobre o PR 47). Entra depois dos dois. A versão será definida no último commit.

## O que muda e por quê

Perguntas comuns iam para uma IA que não recebia a agenda nem o Garmin, ou terminavam em "Aberto, senhor".

- **Agenda, próximo compromisso, sono, recuperação, treino de hoje, chuva (também por período) e e-mail** são respondidos na hora, com os dados do próprio Leonardo e sem chamar uma IA (`renderer/dayanswers.js`). Só valem perguntas inteiras e conhecidas: uma frase que diz algo a mais segue o caminho de antes. A tela mostra a fonte, e uma leitura antiga, parcial ou que falhou é dita como tal.
- **"E por que isso?"**, logo depois de uma resposta sobre o sono, mostra o que foge do normal nos dados do Garmin. Se a resposta falou de duas noites, explica as duas, com as datas; "e a anterior?" ou "e a de sexta?" escolhe uma, que fica valendo. Sem noite definida, pergunta qual. É medida do relógio, não diagnóstico.
- **"Procura na internet ..." e "pesquisa sobre ..."** agora fazem a mesma coisa: pesquisam e respondem com fontes. **Toda pesquisa espera o sim**, em um cartão com a frase exata, que ele pode editar, e com o nome de quem a recebe. Vai só essa frase. Sem IA conectada, o cartão diz que a frase vai para o Google, e só o sim abre.
- **"Pesquisa sobre ..." perde duas coisas:** começava na hora e levava notas e conversa para a IA. Agora pede o sim e vai sem contexto. Vale também para a pesquisa que a voz ao vivo decide fazer.
- **Preço, cotação e resultado de jogo** viram uma oferta de pesquisa, em um cartão. Nada é pesquisado nem gasto antes do sim.
- **"Lembra que eu prefiro ..."** vira uma memória à espera de aprovação. Antes virava tarefa. Vale também com as sugestões automáticas desligadas, porque ele pediu.
- **"Lembra que ... amanhã"** passa a guardar a data: o "ã" no fim da palavra impedia.

## Privacidade

- Agenda, sono, recuperação, treino e e-mail são lidos pela **mesma voz de sempre**. Decisão do Leonardo em 27/12: o texto lido, com horários e números do Garmin, vai para a OpenAI e é pago dentro do teto dele. Antes, este PR usava só a voz do Mac. Ela continua como reserva: sem chave, acima do teto ou se a voz natural falhar.
- Na tela: títulos, remetentes, assuntos e números. Em voz alta: quantidades, horários, previsão e os números do Garmin. Nunca títulos, remetentes ou assuntos.
- Na conversa guardada, que depois vai para a IA, fica só uma linha neutra. A pergunta sobre o dia fica como foi escrita. A pergunta para a internet e a resposta dela não ficam na conversa, no diário nem no registro.
- A frase da pesquisa nunca é dita em voz alta. A resposta, sim: se for lida, o texto vai para a voz da OpenAI, e o cartão avisa.
- Durante a gravação (Showcase) nada disso responde: vale o caminho de antes. Se a gravação começa no meio, a leitura para e o que chegar depois não aparece.
- Parar, ou perguntar outra coisa, descarta a resposta atrasada sobre o dia. A pesquisa parada não paga a IA e não mostra o resultado.

## Condições da revisão 6523176250 (jarvis-cortex, PR 6)

Atendidas aqui: data, origem, estado e fuso; pesquisa só pedida e sem contexto pessoal; preferência como proposta; continuação da conversa com contexto local, por cinco minutos e só se a última resposta foi sobre aquilo.

## Correções da revisão 6523260263

1. **Sono:** "ontem" mostra as duas noites possíveis, com as datas. "E por que isso?" usa a noite da resposta, e uma noite sem registro nunca é trocada por outra.
2. **Chuva:** só as horas que faltam, no fuso do lugar. Previsão parcial, antiga, sem data, que falhou e local não configurado são ditos, cada um do seu jeito.
3. **Fontes:** calendário, notas e lembretes têm estado próprio. Com qualquer um sem leitura, a resposta é "não encontrei, mas não li todas as fontes". O e-mail diz a janela e que a marca do Gmail não é urgência. Cada número da recuperação leva a sua data. Conselho de treino só com sono e mais um dado de hoje, com as ressalvas do agente de treino (dor, conflito, sem treino nas notas).
4. **Pesquisa e privacidade:** como descrito acima. A voz destas respostas mudou depois da revisão, por decisão do Leonardo.
5. **`asked`:** testados repetição, proposta pendente e recusa anterior.

## Correções da revisão 6523489749

1. **Sono:** as duas noites são explicadas, e a escolhida é mantida, como descrito acima.
2. **Autorização:** o sim vale para aquele cartão, por dois minutos. Parar, mudar de assunto, encerrar a conversa ao vivo ou começar a gravar cancela o pedido, e o chat diz que nada saiu. Na voz ao vivo, uma fala que começou antes do cartão não o responde.
3. **Privacidade e destino:** a frase editada passa pelo mesmo filtro. Se o filtro tira algo, ou se mudou a IA que lê as páginas, nada é enviado e um novo cartão mostra o que mudou. Tudo é conferido outra vez antes da síntese paga, também depois de uma aprovação de custo.
4. **Voz ao vivo:** o resultado só é contado se ainda for a vez daquele pedido. Se ele já falou outra coisa, a voz só fica sabendo que acabou, sem o conteúdo. Uma resposta contada pela voz ao vivo não fica na conversa guardada nem no diário.
5. **Um caminho só:** "pesquisa sobre" e "procura na internet", como descrito acima.

Os casos estão em `test/dayanswers.test.js` e `test/e2e/day-answers.js`.

## O que não muda

Visual, limites de gasto, aprovações, ordens aos agentes, painéis e a busca "pesquisa por ..." no Google. A pesquisa automática na internet continua sem existir.

## Arquivos

`renderer/dayanswers.js` (novo), `renderer/app.js`, `renderer/intents.js`, `renderer/index.html`, `renderer/styles.css` (só o campo do cartão), `mnemonic-store.js`, `test/dayanswers.test.js`, `test/e2e/day-answers.js`, `test/e2e/run.js`.

## Provas

- **Executado por mim, no Linux, com dados inventados:** `npm test` e `npm run test:app`. Os resultados do commit exato estão no PR.
- **Só o Mac prova:** Garmin, Google Calendar, Gmail e previsão verdadeiros; as perguntas faladas, porque a transcrição pode mudar a frase; a pesquisa real, que é paga.
- **Não rodou:** nenhum teste pago.

## Limites

- **Na conversa ao vivo estas respostas não existem.** Ela tem ferramentas próprias e não lê a agenda: nos testes, conta como indisponível, não como acerto. "Procura na internet" e "lembra que eu prefiro" valem nela também.
- Um lembrete que se repete aparece só no próximo dia em que toca.
- O dia é o do relógio do Mac, em qualquer fuso.
- "Pesquisa por ..." e "pesquisa no Google ..." continuam abrindo o Google no navegador, na hora, com as palavras dele. Se foi a IA que escreveu a busca, ela também espera o sim.
- Durante a gravação não há pesquisa na internet.
- Na voz clássica, o que ele fala é transcrito pela OpenAI, como antes, também a frase da pesquisa.
- Outra forma de perguntar, fora das conhecidas, continua indo para a IA sem os dados.

## Riscos e como voltar atrás

O risco é responder a uma frase que queria outra coisa. Por isso a leitura exige a frase inteira. Reverter o PR devolve o caminho anterior, sem migração de dados.

## Para o revisor

1. Alguma frase comum é tomada por pergunta do dia sem ser?
2. Algum título, remetente, assunto ou número chega ao histórico, ao diário ou a uma IA?
3. Uma fonte que falhou é sempre dita como falha, e não como "nada marcado"?
4. A memória pedida com as sugestões desligadas (`asked`) é aceitável, já que só cria um item à espera de aprovação?
5. Algo que antes funcionava deixou de funcionar ou passou a gastar sem ele pedir?
