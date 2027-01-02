# Security Foundation E1: parada de emergência e brechas de gasto

Regras lidas em: `6ae828a`

**Quem:** Claude. **PR:** 62, rascunho. **Base:** `6ae828a`.

Segundo envio: atende ao parecer do ChatGPT sobre `2b985f2` (NO-GO). Os detalhes e a resposta ponto a ponto ficam no `jarvis-cortex` (PR 14).

Quarto envio: atende à terceira revisão (NO-GO em `564798d`), no mesmo registro.

Autorização do Leonardo em 02/01/2027: só a E1, em branch isolada, sem merge e sem atualizar o app dele. Plano e condições no `jarvis-cortex` (PR 13).

## O que muda e por quê

- **Parada de emergência** (Card, em Agentes): um clique para todo uso pago, cancela o que está em andamento, pausa os agentes e continua depois de reabrir. Desligar pergunta no Mac. Registro ilegível conta como parado.
- **Excesso:** se um pedido custar mais que a reserva, o processo principal registra a diferença assim que a conhece, qualquer que seja o estado da missão ou do trabalho, e retém novas reservas até um sim no Mac. O acerto compara o total medido com o que já foi contabilizado; ao apagar uma missão ou um trabalho, esse valor (só o número) fica no resumo de custos que o app já guardava. Se a gravação falhar, nada novo é reservado até ela entrar.
- **Perguntas do Mac:** um sim só vale para o que estava perguntado; a parada posterior o anula, e pedidos preparados antes dela não saem.
- **Dia e mês** contados no horário de Dublin e nunca voltam, nem por relógio, fuso ou atualização. O gasto de hoje, gravado antes pela data do Mac, é levado uma vez para a data de Dublin.
- **Pausa dos agentes** decidida no processo principal: dizer "é conversa" não passa.
- **Modelo sem preço oficial não é chamado**, nem com um sim. Acaba o preço substituto.
- **Preços:** faixa acima de 272 mil tokens da OpenAI; cache contado no preço ou acima. Quando a OpenAI não informa quanto gravou no cache, presume-se gravado todo o texto não lido dele, a 1,25× a entrada (tarifa de 30 min da tabela da E0). É um teto nosso, não uma cobrança confirmada; `service_tier: default` nos pedidos à OpenAI; fonte e data junto da tabela.
- **Transcrição:** a duração é medida no processo principal; o que a janela diz não muda o custo. Só saem os dois formatos que o app produz (WebM/Opus e WAV PCM); gravação que não pode ser medida não é enviada.
- **Chaves:** Settings permite apagar a chave salva neste Mac. Não revoga no provedor.
- **Logs:** o registro da voz mascara os formatos de chave e sequências longas opacas.
- **Missão interrompida** pela parada, excesso ou pausa diz o motivo, e não "conta sem créditos".

## O que não muda

Memória, personalidade, Cedar como única voz, briefing, Argos, agentes, permissões de compartilhamento e os tetos atuais. Não há tetos por provedor, teto total, extra de US$ 1, reserva de voz (E1b/E3), livro de gastos (E2) nem compartilhamento por provedor (E4). Acima do teto, um sim no Mac ainda libera o pedido, como hoje.

## O que se perde

- **Muse (Meta):** não há preço oficial, então deixa de ser usado. Com outra chave, o roteador troca e registra o motivo. Só com a chave da Meta, o chat responde que nada foi enviado. Volta quando houver preço verificável.
- **`npm run notes:try -- voice`** (teste pago, manual): desligado, porque gastava fora da parada e dos tetos. O `AGENTS.md` ainda cita o comando; ele só mostra a recusa.

## Arquivos

`company-store.js`, `agent-core-store.js`, `guard/egress.js`, `guard/questions.js`, `renderer/{app,brain,commander,hq,intelligence}.js`, `renderer/index.html`, `voice-log.js`, `evaluation/app.js`, `test/e2e/try-notes.js`, `PERSONAL-NOTES.md`, testes. Nenhum arquivo do PR 57 ou do PR 61.

## Provas

- **Executado por mim (Linux, dados inventados, sem custo):** `npm test` 774/774; `xvfb-run -a npm run test:app` 15/15; `node scripts/version.js check`. Regressões rodadas sobre o commit revisado em cada rodada: falham (duas já passavam e ficam como guarda contra cobrar duas vezes). Roteiro avulso no app real: parar, desligar com o sim e apagar uma chave inventada. Medidor conferido com gravações do Chromium de 3, 4 e 12 s (aceitas; mediu 3, 3,96 e 12).
- **Só lido:** os preços da OpenAI e do Google vêm da pesquisa do ChatGPT na E0; as páginas não abrem neste ambiente.
- **Só o Mac prova:** que o áudio do microfone dele é aceito e medido (se não for, a transcrição é recusada com aviso); voz Cedar, falar por cima e transcrição; o botão de parada e a pergunta para desligar; apagar uma chave no Keychain; vídeo no Argos.
- **Não rodou:** chamadas pagas, contas reais, app do Leonardo.

## Riscos e como voltar atrás

- A parada não traz de volta um pedido que já saiu: o provedor pode cobrar. Vazamento se resolve revogando a chave no provedor.
- Se a gravação de um excesso falhar e o app morrer antes de conseguir gravar, sobra só o que estava reservado.
- O medidor recusa o que não reconhece. Uma versão futura do gravador que escreva algo novo no arquivo seria recusada até o medidor aprender.
- Se o relógio deste Mac esteve adiantado quando houve gasto, o dia fica parado naquela data até o calendário alcançar. Não há botão para voltar; criar uma exceção é decisão do Leonardo.
- A tolerância do excesso é US$ 0,0005. Se uma estimativa ficar curta no uso real, o app retém o uso pago e pede o sim.
- Restaurar à mão uma cópia antiga do banco traz o gasto e a parada daquela cópia.
- O botão fica só no Card.
- Com teto zero, uma missão interrompida ainda pode dizer "sem créditos" (já era assim).
- **Migração:** uma tabela nova (`company_guard`), criada depois da cópia de segurança do dia. Gasto anterior preservado.
- **Voltar atrás:** reverter o PR. A tabela fica e é ignorada; a parada deixa de valer.

## Para o revisor

1. As condições do registro privado foram atendidas? A parada cobre todo caminho pago? Ver `recheck` em `guard/egress.js` e `why()` em `company-store.js`.
2. A janela consegue, sem o sim do Mac, desligar a parada, liberar o excesso ou zerar o dia?
3. O medidor de áudio pode contar menos que o provedor cobra?
4. A perda do Muse e do teste pago de voz está aceitável?
