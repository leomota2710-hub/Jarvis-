# Respostas sobre o dia (entrega A do uso diário)

Regras lidas em: `72b85ca`

**Quem:** Claude. **PR:** este. **Base:** `39b5256` (PR 48, sobre a main `72b85ca`). Entra depois dele. A versão será definida no último commit.

## O que muda e por quê

Perguntas comuns iam para uma IA que não recebia a agenda nem o Garmin, ou terminavam em "Aberto, senhor".

- **Agenda, próximo compromisso, sono, recuperação, treino de hoje, chuva (também por período) e e-mail** são respondidos na hora, com os dados do próprio Leonardo e sem chamar uma IA (`renderer/dayanswers.js`). Só valem perguntas inteiras e conhecidas: uma frase que diz algo a mais segue o caminho de antes. A tela mostra a fonte, e uma leitura antiga, parcial ou que falhou é dita como tal.
- **"E por que isso?"**, logo depois de uma resposta sobre o sono, mostra o que foge do normal nos dados do Garmin. Se a resposta falou de duas noites, explica as duas, com as datas; "e a anterior?" ou "e a de sexta?" escolhe uma, que fica valendo. Sem noite definida, pergunta qual. É medida do relógio, não diagnóstico.
- **"Procura na internet ..." e "pesquisa sobre ..."** agora fazem a mesma coisa: pesquisam e respondem com fontes. **Toda pesquisa espera o sim**, em um cartão com a frase exata, que ele pode editar, e com o nome de quem a recebe. Para o buscador vai só essa frase. Sem IA conectada, o cartão diz que a frase vai para o Google, e só o sim abre.
- **"Pesquisa sobre ..." muda:** começava na hora e levava notas e conversa para a IA. Agora pede o sim, e o contexto é usado no Mac, antes do envio (`renderer/webcontext.js`, sem IA). "O preço disso" vira a frase completa, a partir do que ele disse por último, e o cartão mostra de onde ela veio. Vale também para a pesquisa que a voz ao vivo decide fazer.
- **"... para o meu projeto"** nunca vai para o buscador. O cartão mostra, à parte, um resumo curto do projeto (nome, próximo passo e, se houver, uma decisão e uma memória aprovada), que ele pode editar. O resumo vai só para a IA nomeada, e só se ele marcar a caixa. Um "sim" sem a caixa marcada não o envia.
- **Quando não dá para saber** a que "isso" ou "meu projeto" se refere, ele pergunta. Nada é enviado nem gasto.
- **Depois de uma pesquisa:** "e o outro?" mostra de novo a resposta anterior, de graça. "Compare com o anterior", "qual é melhor para meu projeto?" e "e quanto custa?" usam as respostas e fontes que ele já tem, sem pesquisar de novo. É uma consulta paga à IA, então um cartão diz o que vai e para quem, e espera o sim.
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

## Correções da revisão 6523661476

1. **Destinatário:** a IA e o modelo do cartão são conferidos no momento do envio. Nesse pedido, nenhum outro provedor ou modelo entra como reserva: se o aprovado não responde, ele diz que falhou.
2. **Cancelamento:** se ele muda de assunto antes de a leitura das páginas começar, ela não começa e nada é cobrado. Se já começou, a resposta aparece com o nome da pesquisa e não é lida.
3. **Contexto:** voltou, como descrito acima. As falas e as respostas usadas para isso ficam só na memória da janela (até 8 falas e 4 pesquisas), somem ao fechar o app, não são guardadas durante a gravação e não entram na conversa que vai para a IA.

## Correções da revisão 6524671718

1. **O sim termina com a conversa em que foi dado.** Encerrar a conversa, perder a conexão, reconectar ou começar uma gravação, mesmo que ela já tenha acabado, anula a pesquisa confirmada para sempre: enquanto as páginas são lidas, na espera do controle de gastos ou durante a resposta. Nada novo é pago. Se a chamada já tinha saído, o custo é contado e o texto não aparece. Uma conversa nova não reaproveita o sim antigo.
2. **Continuar uma pesquisa também na voz ao vivo.** "Compare com o anterior", "e o outro?", "qual é melhor?" e "qual serve ao meu projeto?" seguem o mesmo caminho do chat, com o cartão na tela e sem pesquisar de novo.
3. **Mudar de assunto e voltar.** "Voltando às barracas, qual é melhor?" acha a pesquisa pelo nome. "Compare com o anterior" fora de hora pergunta quais, com os nomes só na tela.

**Limites desta regra:** são palavras, não compreensão. O nome precisa ter uma palavra da pesquisa, só singular e plural simples são reconhecidos, e "e o outro?" depois de outro assunto vai para a conversa comum. Na voz ao vivo a transcrição pode mudar a frase, e a voz pode dizer algo curto antes de receber o resultado. Isso só o Mac mostra.

## Correção da revisão 6524814905

**A mesma regra vale antes do sim.** A pesquisa pertence à conversa em que foi pedida desde a primeira palavra: enquanto o contexto é procurado no Mac, com o cartão aberto e na fila atrás de outro cartão. Encerrar, abrir outra conversa, reconectar, parar ou gravar, mesmo que a gravação já tenha acabado, desfaz o pedido. Nenhum cartão antigo aparece depois nem aceita um sim dado em outra conversa. Isso vale também para um cartão pedido no chat quando a voz ao vivo começa.

**O que se nota:** se a internet cai e a voz ao vivo reconecta com o cartão aberto, é preciso pedir a pesquisa de novo.

## O que não muda

Visual, limites de gasto, aprovações, ordens aos agentes, painéis e a busca "pesquisa por ..." no Google. A pesquisa automática na internet continua sem existir.

## Arquivos

`renderer/dayanswers.js` e `renderer/webcontext.js` (novos), `renderer/brain.js`, `renderer/power.js`, `renderer/app.js`, `renderer/intents.js`, `renderer/index.html`, `renderer/styles.css` (só o campo do cartão), `mnemonic-store.js`, `test/dayanswers.test.js`, `test/webcontext.test.js`, `test/e2e/day-answers.js`, `test/e2e/run.js`.

## Provas

- **Executado por mim, no Linux, com dados inventados:** `npm test` e `npm run test:app`. Os resultados do commit exato estão no PR.
- **Só o Mac prova:** Garmin, Google Calendar, Gmail e previsão verdadeiros; as perguntas faladas, porque a transcrição pode mudar a frase; a pesquisa real, que é paga.
- **Não rodou:** nenhum teste pago.

## Limites

- **Na conversa ao vivo estas respostas não existem.** Ela tem ferramentas próprias e não lê a agenda: nos testes, conta como indisponível, não como acerto. "Procura na internet" e "lembra que eu prefiro" valem nela também.
- Um lembrete que se repete aparece só no próximo dia em que toca.
- O dia é o do relógio do Mac, em qualquer fuso.
- "Pesquisa por ..." e "pesquisa no Google ..." continuam abrindo o Google no navegador, na hora, com as palavras dele. Se foi a IA que escreveu a busca, ela também espera o sim.
- O contexto entende só referências diretas ("isso", "dele", "dessa barraca", "meu projeto"). A frase completada pode soar estranha, e por isso é editável.
- As continuações sem nome valem só logo depois da resposta da pesquisa. Depois de outro assunto, é preciso citar a pesquisa.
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
