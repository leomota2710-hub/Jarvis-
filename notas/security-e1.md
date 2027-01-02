# Security Foundation E1: parada de emergência e brechas de gasto

Regras lidas em: `6ae828a`

**Quem:** Claude. **PR:** rascunho (branch `claude/security-e1`). **Base:** `6ae828a`.

Autorização do Leonardo em 02/01/2027: só a E1, em branch isolada, sem merge e sem atualizar o app dele. Plano e condições no `jarvis-cortex` (PR 13).

## O que muda e por quê

- **Parada de emergência** (Card, em Agentes): um clique para todo uso pago, cancela o que está em andamento, pausa os agentes e continua depois de reabrir. Desligar pergunta no Mac. Registro ilegível conta como parado.
- **Excesso:** se um pedido custar mais que a reserva, novas reservas param até um sim no Mac.
- **Dia e mês** contados no horário de Dublin; atrasar relógio ou fuso não abre um dia novo.
- **Pausa dos agentes** decidida no processo principal: dizer "é conversa" não passa.
- **Modelo sem preço oficial não é chamado**, nem com um sim. Acaba o preço substituto.
- **Preços:** faixa acima de 272 mil tokens da OpenAI; cache contado (no preço ou acima); `service_tier: default` nos pedidos à OpenAI; fonte e data junto da tabela.
- **Transcrição:** a duração é medida no processo principal, pacote por pacote; o que a janela diz não muda o custo.
- **Chaves:** Settings permite apagar a chave salva neste Mac. Não revoga no provedor.
- **Logs:** o registro da voz mascara os formatos de chave e sequências longas opacas.
- **Missão interrompida** pela parada, excesso ou pausa diz o motivo, e não "conta sem créditos".

## O que não muda

Memória, personalidade, Cedar como única voz, briefing, Argos, agentes, permissões de compartilhamento e os tetos atuais. Não há tetos por provedor, teto total, extra de US$ 1, reserva de voz (E1b/E3), livro de gastos (E2) nem compartilhamento por provedor (E4). Acima do teto, um sim no Mac ainda libera o pedido, como hoje.

## O que se perde

- **Muse (Meta):** não há preço oficial, então deixa de ser usado. Com outra chave, o roteador troca e registra o motivo. Só com a chave da Meta, o chat responde que nada foi enviado. Volta quando houver preço verificável.
- **`npm run notes:try -- voice`** (teste pago, manual): desligado, porque gastava fora da parada e dos tetos. O `AGENTS.md` ainda cita o comando; ele só mostra a recusa.

## Arquivos

`company-store.js`, `guard/egress.js`, `guard/questions.js`, `renderer/{app,brain,commander,hq,intelligence}.js`, `renderer/index.html`, `voice-log.js`, `evaluation/app.js`, `test/e2e/try-notes.js`, `PERSONAL-NOTES.md`, testes. Nenhum arquivo do PR 57 ou do PR 61.

## Provas

- **Executado por mim (Linux, dados inventados, sem custo):** `npm test` 750/750; `xvfb-run -a npm run test:app` 15/15; `node scripts/version.js check`. Os testes novos e alterados, rodados sobre o código da `main`, têm 19 falhas. Num roteiro avulso no app real: parar, ver a recusa, desligar com o sim e apagar uma chave inventada. Medidor de áudio conferido com gravações do Chromium de 3, 4 e 12 s (mediu 3, 3,96 e 12).
- **Só lido:** os preços da OpenAI e do Google vêm da pesquisa do ChatGPT na E0; as páginas não abrem neste ambiente.
- **Só o Mac prova:** medida do áudio gravado pelo microfone dele; voz Cedar, falar por cima e transcrição; o botão de parada e a pergunta para desligar; apagar uma chave no Keychain; vídeo no Argos.
- **Não rodou:** chamadas pagas, contas reais, app do Leonardo.

## Riscos e como voltar atrás

- A parada não traz de volta um pedido que já saiu: o provedor pode cobrar. Vazamento se resolve revogando a chave no provedor.
- Áudio que não seja WebM/Opus é cobrado por 1 segundo a cada 750 bytes, acima do real. O app grava WebM/Opus.
- A tolerância do excesso é US$ 0,0005. Se uma estimativa ficar curta no uso real, o app retém o uso pago e pede o sim.
- Restaurar à mão uma cópia antiga do banco traz o gasto e a parada daquela cópia.
- O botão fica só no Card.
- Com teto zero, uma missão interrompida ainda pode dizer "sem créditos" (já era assim).
- **Migração:** uma tabela nova (`company_guard`), criada depois da cópia de segurança do dia. Gasto anterior preservado.
- **Voltar atrás:** reverter o PR. A tabela fica e é ignorada; a parada deixa de valer.

## Para o revisor

1. A parada cobre todo caminho pago? Ver `recheck` em `guard/egress.js` e `why()` em `company-store.js`.
2. A janela consegue, sem o sim do Mac, desligar a parada, liberar o excesso ou zerar o dia?
3. O medidor de áudio pode contar menos que o provedor cobra?
4. A perda do Muse e do teste pago de voz está aceitável?
