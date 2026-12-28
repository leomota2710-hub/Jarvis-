Regras lidas em: 72b85caa81111f1fc7111d9c76120bf66eb80487

# Voz presa em "Speaking" e entregas curtas dos agentes

Regras lidas em: `8d20597` (reconferidas na `main` 72b85ca)

**Quem:** Claude. **PR:** o desta branch. **Base:** PR 50 (`9a8093f`), que contém os PRs 48 e 49 e a `main` 72b85ca.

## O que aconteceu

Na v0.51.2.2, o Scout terminou uma pesquisa, um texto enorme abriu no chat e o JARVIS ficou em "Speaking", sem som. São dois defeitos separados:

1. **A trava.** Na conversa ao vivo, o app só saía de "Speaking" quando a OpenAI avisava que o som tinha acabado. Sem esse aviso, não havia prazo. Na voz clássica, "Speaking" aparecia antes de existir som, uma leitura congelada podia esperar 3 minutos e uma voz do Mac travada era tentada de novo com outros nomes. O botão "Stop conversation" aparece nos dois modos, então ele não diz qual falhou.
2. **O texto enorme.** A entrega punha até 3.500 caracteres no chat e nunca era falada.

Os PRs 48 e 50 não corrigem nenhum dos dois. O 48 só usa a voz do Mac quando a leitura não confere com o texto.

**A causa exata no Mac do Leonardo não está provada.** O que está provado é que a falta do aviso de fim deixa o app preso, e que agora não deixa mais.

## O que muda e por quê

Primeiro commit, só a trava:

- Ao vivo, o app mede a cada segundo o som que chega. Com 6 segundos sem som, volta a ouvir. Se nada foi ouvido, a voz do Mac lê a resposta com o microfone fechado, e a conversa continua. Duas respostas mudas seguidas passam a conversa para a voz clássica. Onde não dá para medir, vale um prazo pelo tamanho do texto.
- Na clássica, "Speaking" só aparece com som. Antes, aparece "Preparando a voz…". Leitura congelada por 8 segundos passa para a voz do Mac. A voz do Mac também tem prazo.

Segundo commit, as entregas:

- No chat: até cinco linhas e o botão "Abrir a entrega completa", que já existia. Nada abre sozinho.
- Em voz: a conclusão, o motivo e o próximo passo, em no máximo 60 palavras. Espera o Leonardo terminar de falar e depois volta a ouvir.
- O resumo é escrito no mesmo pedido que faz o trabalho, sem pedido pago a mais, e passa pela mesma revisão. Se faltar ou vier quebrado, usa apenas uma frase completa do trabalho ou um aviso neutro, nunca uma frase cortada.
- As recomendações usam a Ficha, as decisões e o contexto já autorizado. O novo acesso a memórias locais brutas foi suspenso a pedido do fundador (`CORTEX.md`).
- **Uma voz só, por ordem do Leonardo em 28/12/2026:** as entregas de saúde e de negócios também são lidas pela voz escolhida, a Cedar, dentro do teto. A voz do Mac é só reserva, quando a outra falha ou falta saldo. O alcance é o texto falado: o relatório não vai para a voz, e o histórico do chat guarda só um aviso.
- Ao começar a gravar, uma entrega que está sendo lida para na hora, e uma anterior à gravação não é lida depois.
- O contexto autorizado das entregas não protegidas continua disponível para as próximas perguntas. As protegidas ficam somente na área dos agentes; o leitor verificado usa uma sessão de voz separada, com reserva no teto antes do envio.

## O que não muda

Design, autorizações, teto de gastos, revisão das entregas e a linha de vídeo. O que toca saúde ou dinheiro continua fora do histórico do chat, e memórias desses assuntos continuam sem chegar aos agentes. O que ninguém conferiu nunca é lido.

## Arquivos

`renderer/realtime.js`, `renderer/app.js`, `renderer/commander.js`, `renderer/voice.js`, `renderer/calling.js`, `system-voice.js`, `voice-log.js`, `cortex/gate.js`, `CORTEX.md` e testes.

## Provas

- **Executado por mim, no Linux:** na pilha completa (PRs 48, 49, 50 e este): `npm test`, 677 de 677. `npm run test:app`, 14 de 14 roteiros, dois deste PR: `voice-stuck` (som real de WebRTC dentro do app) e `agent-delivery`. Os testes da trava falham no código anterior.
- **Só o Mac prova:** microfone, voz ao vivo da OpenAI, voz do Mac e a saída de som. Uma saída errada ou muda no próprio Mac não é detectada: para o app, o som saiu.
- **Não rodou:** as novas instruções de resumo com a IA real, porque é pago. As respostas gravadas de `npm run agents` cobrem as instruções antigas, que não mudaram. O app acrescenta o pedido do resumo por cima.

## Teste no Mac, com dados inventados

1. Inicie a conversa e diga: "Pede pro Scout pesquisar tênis de corrida para iniciantes". Esperado: até cinco linhas no chat, fala curta e o botão do relatório.
2. Pergunte logo depois: "E qual é o mais barato?". Esperado: ele responde normalmente.
3. Repita o passo 1 com a voz ao vivo desligada em Settings.
4. Clique em "Abrir a entrega completa". Esperado: o relatório inteiro.

Se travar, a linha `silent` ou `failed` em `voice-log.txt` diz o que houve.

## Riscos e como voltar atrás

- Enquanto a voz do Mac lê uma resposta ao vivo, o microfone fica fechado: para interromper, use o botão.
- A entrega falada na conversa ao vivo é uma resposta paga curta, dentro do teto.
- Uma memória que cita valor ou saúde não chega aos agentes, mesmo quando ajudaria.
- Voltar atrás: reverter os commits. O segundo pode sair sem o primeiro.

## Para o revisor

1. Um "Speaking" sem fim é possível em algum caminho?
2. Uma resposta que está sendo ouvida pode ser cortada?
3. O leitor `mission` com memórias e objetivos respeita os limites de privacidade?
4. Nas entregas de saúde e de negócios, algo além do texto falado chega à OpenAI pela voz, ou o texto falado chega ao histórico do chat? Mandar o texto falado é ordem do Leonardo, não falha.

Revisão da implementação: a integração com os PRs 49 e 50 e as novas regressões são relatadas no PR 51. A prova anterior não equivale a teste no commit novo.
