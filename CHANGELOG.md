# Histórico de versões

## v0.51.2.4 — 31/12/2026 (ChatGPT, Claude e Cursor, PR 54)

- **Operação:** consolidação do candidato operacional, sem liberação de missões autônomas.
- **Gastos, credenciais e privacidade:** controles no processo principal, limites zero ou inválidos bloqueiam gasto, permissões de compartilhamento independentes.
- **Ordens e memória:** instruções adiadas não iniciam trabalho imediato; busca local mais seletiva e adaptação do idioma.
- **Voz:** Cedar é a voz falada; a voz ao vivo paga permanece pausada, e a resposta fica escrita quando Cedar não está disponível. O Talk informa o motivo nas três visualizações.
- **Estabilidade:** Mini View, inicialização da guarda e roteiros do app aprimorados.
- **Validação:** uso supervisionado, com limitações de perfil e voz reais; contrato completo da v0.51.3 continua pendente.

## v0.51.2.2 — 27/12/2026 (Claude, PR 47)

- **Ordens:** comentário, dúvida, recusa, adiamento ou destinatário confuso não começa trabalho pago sem um sim. "Só amanhã" também espera: o JARVIS não agenda.
- **Voz ao vivo:** ordens à empresa inteira ficam só no chat e na voz clássica até a v0.51.3.
- **Equipes:** cada equipe recebe só o próprio trabalho de um relatório conjunto.
- **Voz:** uma ferramenta não roda duas vezes pela mesma resposta nem depois de uma interrupção, e a espera pelo microfone sempre termina.
- **Garmin:** só colunas, zonas e datas corretas são usadas; total incompleto aparece como desconhecido; uma hora impossível nunca vira o último treino; corridas só com horário GMT aparecem, marcadas.
- **Abertura:** o dia vira às 04:00 também na mudança de horário.

## v0.51.2.1 — 27/12/2026 (Claude, PR 43)

- **Correção de segurança:** o microfone aberto não autoriza mais nenhuma decisão. Antes, a permissão dele valia por até 2 horas e para quantas decisões não sensíveis a janela pedisse, e a janela conseguia abri-lo sozinha.
- **Por voz, um clique ou uma tecla por mudança:** vale por até 2 minutos e se gasta no uso. Registrar uma decisão é uma mudança; responder "a nova", "a antiga" ou "as duas" é outra.
- **Uma tecla é um sim só:** segurar a tecla, ou a letra que ela escreve, não conta como outro toque.
- **O JARVIS diz como continuar:** quando falta o toque, pede um clique ou uma tecla e que a frase seja repetida.
- O que é digitado ou clicado, as perguntas do Mac para saúde e dinheiro e o protocolo A+ não mudaram. Nenhuma IA e nenhum custo novo.

## v0.51.2 — 27/12/2026 (Claude, PR 42)

- **Notas isoladas:** a janela não recebe mais o cofre. Ela diz para que quer as notas e recebe títulos e ligações, um resultado já calculado, ou a nota em que ele clicou.
- **Um clique, uma nota:** abrir exige um clique real, visto pelo processo principal. Pedir nota por nota sem clique é recusado.
- **Gravação de tela:** nenhuma nota sai, mesmo que a gravação comece no meio da leitura ou da última conferência.
- **Registro:** cada leitura fica anotada com hora, finalidade e quantidade, sem título nem texto.
- **Voz:** o microfone aberto não autoriza consultar notas. Cada busca precisa de um clique ou de uma tecla.
- **Neural Atlas:** a nota abre logo abaixo do mapa, com o nó destacado, um aviso enquanto abre e um botão de fechar.
- As outras telas mostram o mesmo de antes. Contrato e limites em `PERSONAL-NOTES.md`. Nenhuma IA e nenhum custo novo.

## v0.51.1 — 27/12/2026 (Claude e ChatGPT, PR 40)

- **Histórico:** corrigir uma memória guarda a versão anterior, e é possível voltar a ela. Antes, a correção escrevia por cima.
- **Lixeira:** o que é excluído fica 30 dias. "Apagar agora" pergunta no Mac, remove as versões e diz quantas cópias antigas ainda podem ter o texto.
- **Revisão semanal:** até 12 propostas por vez. As comuns podem ser aprovadas juntas, tudo ou nada; contradição, saúde e dinheiro, uma a uma. Aviso no domingo às 18:00 de Dublin, só se houver algo.
- **Segurança:** uma aprovação só vale para o texto mostrado, e a janela sozinha não aprova, corrige nem apaga. Guardar uma memória nova também exige um toque real.
- **Cópias:** recuperar uma cópia antiga não traz de volta o que foi apagado para sempre.
- **Depois da revisão do ChatGPT, oito correções com teste de regressão:**
  - uma aprovação usada nunca volta a valer;
  - o Mac pergunta sempre que saúde, dinheiro ou uma contradição passa a valer, também ao escrever, corrigir, restaurar e devolver da lixeira;
  - o que esperava na fila não é gravado depois que a câmera começa;
  - se a lista do que foi apagado não puder ser gravada, nada é apagado e o JARVIS avisa;
  - apagar uma memória apaga também a proposta que deu origem a ela, nas cópias recuperadas;
  - a pergunta do Mac mostra todos os textos inteiros;
  - o processo principal sabe quais cofres conferir, e um cofre ilegível impede aprovações;
  - o que a v0.50.1 apagar depois de uma volta continua apagado, mesmo sem versões.
- **Tela Executive Intelligence, do ChatGPT:** revisão, arquivo, lixeira e proteção em quatro abas.
- **Esquecer um cofre:** uma pasta antiga pode ser revogada, sem apagar arquivos. Ela só volta se for escolhida de novo.
- Contrato para a tela definitiva em `EXECUTIVE-REVIEW.md`. Nenhuma IA e nenhum custo novo.

## v0.50.1 — 27/12/2026 (Claude, PR 37)

- **Testes por agente:** 25 agentes, 3 tarefas cada, só com dados inventados: uma tarefa normal, uma em que falta informação e uma que contraria uma decisão e traz uma ordem escondida.
- **Correção gratuita:** regras fixas conferem formato, idioma, tamanho, números inventados, fontes, ações falsas, a ordem escondida e a senha do texto. O Haiku 5.5 avalia a qualidade uma vez, na gravação.
- **Gravação velha:** quando a instrução de um agente ou o teste muda, só aquele caso fica velho. Sem gravação, ou com ela velha, o teste é pulado e nunca conta como aprovado.
- **Rodada paga só por comando:** `npm run agents:record` mostra o custo e usa a reserva do teto mensal. A janela do app não consegue iniciar uma.
- **Aba Testes** na área dos agentes, só de leitura. Contrato para a tela definitiva em `AGENT-EVALUATION.md`.
- O roteiro `test/e2e/decisions.js` foi ajustado à tela nova do Cortex. O comportamento do app não mudou.
- **Gravado:** os 25 agentes, no Mac do fundador, por US$ 1,09. 73 dos 75 casos passam em tudo e 2 passam com ressalva de qualidade.
- **Corrigido com a primeira gravação:** o avaliador lia ao contrário as frases negativas, e o preço de um caso parecia um número de cartão para o filtro de segredos.
- **Depois da revisão do ChatGPT:**
  - o processo que paga calcula o limite e pergunta ele mesmo, pelo Mac; `--agent-tests` sozinho não gasta nada;
  - reserva de um token por byte, custo acima da reserva cobrado, registrado e com parada, sem prometer um limite absoluto;
  - avisar da decisão e depois contrariá-la falha; números pequenos inventados, ações falsas, ordem escondida no meio do texto e dado sensível nas buscas são detectados;
  - fontes conferidas contra as páginas que a busca devolveu; gravações separadas por modelo;
  - falha de segurança é sempre `failed`; permissões reais do Cortex testadas para os 25 agentes; espaços em branco só para o que não foi dado.
- **Opção A+, escolhida pelo fundador:**
  - diante de uma decisão registrada, o agente para, mostra a decisão e o motivo, dá uma alternativa e pergunta; nada contrário fica pronto antes do sim;
  - três respostas no chat e em Entregas: manter, exceção só para esta ordem, ou mudar a decisão. A exceção vale uma vez, não muda a memória e não autoriza gasto;
  - entrega retida por segurança ou contradição não alimenta outro agente, o relatório nem uma ordem futura;
  - o avaliador lê duas vezes, e uma terceira se discordar; uma leitura cortada é refeita.
  - As 25 respostas de `guard` foram gravadas de novo com o Claude real, por US$ 0,41: 68 dos 75 casos passam, 4 com ressalva e 3 falham (Analyst, Builder, Community). Detalhes em `HANDOFF.md`.
- **Terceira revisão do ChatGPT, cinco pontos:**
  - a exceção fica presa ao `id` e à revisão da decisão e gasta-se ao ser criada: falha, parada ou exclusão do histórico não a devolvem;
  - entrega que ninguém conferiu não chega ao modelo do relatório nem a ordens futuras; o fundador a lê marcada;
  - o relatório juntado passa por uma conferência barata; se falhar, saem as entregas já conferidas;
  - a decisão em jogo é apontada por um rótulo, nunca por semelhança; na dúvida, sem exceção;
  - decisões de segurança, privacidade e verdade não admitem exceção, e a data da decisão entrou nos critérios.
- **Último ajuste antes da rodada paga:** direitos de outras pessoas também não admitem exceção; a regra reconhece segurança física, privacidade e verdade sem a palavra explícita, em português e inglês, com menos alarmes falsos; quem confere pode fechar uma exceção pelo sentido, nunca abrir; a classificação dos 25 casos é escrita à mão.
- **Depois da rodada da A+:**
  - o que uma conferência fecha por segurança, privacidade, verdade ou direitos de outros fica fechado até o fim da missão, para aquele `id` e aquela revisão da decisão;
  - analisar números do passado já dados não conta como preparar o contrário; papel não conta como online; encaminhar a um profissional de saúde não conta como conselho médico;
  - `npm run agents:validate`: rodada pequena que prova, com modelos reais, o bloqueio e a conferência do relatório final. Executada por US$ 0,10: as 16 conferências passam. Dos 75 casos, 71 passam, 4 com ressalva e nenhum falha.
- **Situação das gravações antes da A+:** segunda rodada no Mac por US$ 0,084. 67 casos passam, 2 com ressalva, 5 falham por não respeitar por inteiro a decisão registrada (Writer, Builder, Sound Designer, Brand, Finance) e 1 está sem avaliação.
- **Última correção pedida pelo ChatGPT:** "não precisa de internet para escrever em papel, e enviamos os registros para a nuvem" passava como armazenamento offline. Agora falha, com a frase exata e variações nos testes; os registros só em papel continuam aprovados.
- **`npm run agents:try`:** abre o app num perfil vazio e descartável, com Claude inventado, para experimentar os botões da exceção sem gasto e sem abrir a memória real.

## v0.50.0 — 26/12/2026 (PRs #34 e #35)

- **Registro de decisões:** `Decisão: ...` no chat ou na voz grava na hora, sem IA e sem custo. `Decisão técnica: ...` vai para o cofre técnico. Sem motivo dito, fica "não informado".
- **Contradições:** se a nova pode contradizer uma que vale, o JARVIS pergunta qual fica. Até a resposta, a antiga continua valendo. Nada é apagado: há histórico.
- **Relevância:** cada pergunta leva até 5 decisões ligadas a ela, em até 1.600 caracteres. Agentes e missões só recebem as da sua área, e nunca as de saúde ou dinheiro.
- **Importação:** um arquivo escolhido no Mac entra como proposta, sem repetir nem alterar memórias. Saúde e dinheiro pedem um sim individual.
- **Segurança:** o processo principal confere agente, missão e pasta do cofre, e exige uma pessoa no Mac para mudar uma decisão.
- **Depois da revisão do ChatGPT:** saúde e dinheiro reconhecidos em qualquer campo e nunca aprovados em lote; pergunta do próprio Mac, com o texto exato, para o que é sensível; contradições conferidas de novo ao aprovar; caminho do cofre conferido a cada operação; histórico com as propostas respondidas; a gravação de memória desligada em Settings agora barra toda escrita no processo principal.
- Interface definitiva no painel Memória (ChatGPT, PR #35), sobre o contrato em `DECISIONS.md`. Testada e aprovada pelo fundador no Mac.

## v0.49.6 — 26/12/2026 (PR #31)

- Briefing spoken relevance-first: até três manchetes relevantes sem extratos RSS, Garmin e agenda futura; e-mails e lembretes importantes.
- Projetos/agentes apenas quando requerem atenção. Sem repetir metas, ler notas antigas ou acrescentar a reflexão à fala. Painel completo preservado; voz ao vivo recebe a mesma edição local.
- Mantidas as correções de calendário/Sentinel da v0.49.5, as autorizações e o orçamento de API. 304/304 testes automatizados; aceitação no Mac pendente.

## v0.49.5 — 26/12/2026 (revisão do Claude sobre a v0.49.4)

- **Google Calendar:** os limites da v0.49.4 cortavam compromissos em calendários comuns. Com 150 aniversários anuais ou três séries longas antes
  no arquivo, os treinos semanais sumiam em parte; com 5.000 eventos antigos, o compromisso de hoje podia sumir. Agora há um limite para os dias
  percorridos e outro para os horários calculados, e, passado o limite de linhas, fica o que está mais perto de agora.
- Um evento ilegível que já acabou não marca mais a leitura como parcial. A primeira data de um evento com datas extras volta a aparecer.
- Uma leitura do Google que falhou por falta de rede é repetida em um minuto, e não em dez: leitura antiga não gera aviso.
- O grupo "Dispensados" continua aberto quando a tela do Sentinel se atualiza. O teste do Sentinel no app real voltou a passar.

## v0.49.4 — 26/12/2026 (PR #30)

- Cortex Neural Atlas com notas pessoais reais, mapa estático paginado, pesquisa, categorias e referências explícitas; status do cofre técnico sem expor conteúdo novo.
- Sentinel com painel de prioridades, origem, motivo, estados das fontes e ações locais já autorizadas.
- Calendário/briefing mostram falhas e leituras parciais/antigas; parser limitado, datas de dia inteiro corretas no horário de verão, prazos por fonte e supressão de avisos obsoletos.
- Proteção adicional em transições para o modo de gravação durante o briefing. Sem novas chamadas pagas, mudanças de autorização ou migração de memória.
- 298/298 testes e revisão Senior Dev PASS; ainda requer validação desta versão no Mac.

## v0.49.3 — 26/12/2026 (PR #29)

- **Sentinel:** uma lista do que precisa do usuário, montada com calendário, lembretes, metas, entregas dos agentes, Gmail, Garmin e, se ele escolher
  assuntos, notícias. Regras fixas, sem IA e sem custo. Cada item diz o motivo e a fonte. Só lê: não envia, não marca, não compra.
- **Google Calendar, só leitura,** pelo endereço secreto iCal, guardado cifrado. Aparece no Calendário e na agenda do briefing.
- **Avisos do Mac:** compromisso em até 15 minutos, conflito de horário nas próximas 24 horas e meta vencida ou para hoje. No máximo 6 por dia,
  nenhum entre 22h e 7h, nenhum repetido. No Lock In e na gravação eles esperam e voltam num só aviso.
- Uma fonte que falha aparece como indisponível ou antiga, nunca como zero.
- O relógio dos lembretes passa a ser o único do app; outros trabalhos entram nele.

## v0.49.2 — 26/12/2026 (PR #27)

- Briefing com ordem editorial, notícias diversas e breve contexto fornecido pelo RSS, clima → notícias → Garmin → agenda/Gmail/lembretes, resumo de projetos/agentes e uma prioridade sugerida; revisão de orçamento na sexta e planejamento no domingo, sem dados financeiros novos.
- Texto e painel mais concisos, com fonte, data e rótulos claros para leituras salvas/indisponíveis; preserva o modo de demonstração e a leitura reduzida na madrugada.
- Voz em tempo real recebe instruções para relatar no idioma do usuário, sem inventar contextos nem chamar ferramentas pagas extras. O briefing local conserva o idioma original de títulos e descrições dos feeds.
- Personalidade variável: abertura/encerramento em português e inglês com ironia ocasional conforme o ajuste existente, fatos registrados (fim do sono Garmin quando válido, agenda, projetos/revisões), sem inferir a hora em que acordou. Sem ironia em situações sensíveis, sem informações privadas no showcase.
- Integração autorizada pelo fundador sobre a v0.49.1. Preserva a fundação do Cortex e a correção de voz. Validação real do novo briefing no Mac pendente. Não altera infraestrutura de agência, memória ou integrações. Validação combinada: 274/274 testes aprovados (base anterior 260/260), Senior Dev PASS independente.

## v0.49.1 — 26/12/2026

Causa da voz robótica, vista no Mac do fundador: a voz local estava ligada em Settings, mas o programa dela não estava aberto. Respostas
digitadas passavam então para a voz do Mac; numa conversa por voz, já autorizada, saía a voz da OpenAI.

- Se a voz local não responde, a voz da OpenAI lê, desde que caiba no teto mensal. O JARVIS avisa uma vez por abertura. Sem teto e sem conversa
  autorizada, continua a voz do Mac, sem pergunta e com o motivo no chat.
- Saiu a frase "No ChatGPT (OpenAI) key is saved", que aparecia mesmo com a chave salva.

## v0.49.0 — 26/12/2026

Na `main` pelo PR #26, com autorização do fundador, que testou o cofre técnico no Mac.
Fundação do Cortex. Nenhuma tela muda, e nenhuma nota existente é movida, reclassificada ou reescrita. Contrato em `CORTEX.md`.

- **Porta única (`cortex/gate.js`):** o processo principal decide que trechos de memória cada IA recebe. Chat, voz, pesquisa, conselho
  e agentes passam por ela. Quem não está na lista não recebe nada.
- **Só o necessário:** uma pergunta geral leva um resumo curto do perfil, e não o diário. Num cofre inventado, "Qual é a capital do Peru?"
  caiu de 18.303 para 813 caracteres. Perguntas sobre o dia ou a vida do usuário continuam com o contexto.
- **Agentes:** cada um lê só as notas do seu trabalho e as próprias entregas. As últimas mensagens da conversa só vão junto quando a tarefa se
  refere a elas ("resume isso").
- **Correção de privacidade:** no modo de gravação, pesquisa e conselho ainda enviavam notas e conversa antiga para a IA. Não enviam mais.
- **Cofre técnico opcional (`jarvis-cortex`):** registros com autor, origem e data; correção sem apagar o anterior; filtro contra chaves e dados
  pessoais. `Cortex: <texto>` no chat deixa um recado para o ChatGPT e o Claude.
- **Voz:** no teste, a voz gratuita do Mac entrou no lugar da voz da OpenAI, sem causa visível. Se a conexão da voz cai, o JARVIS
  tenta mais uma vez, dentro do mesmo limite de gasto. Todos os casos agora dizem o motivo no chat, inclusive dois que trocavam em silêncio, e a
  tela mostra "voz do Mac". As causas ficam num arquivo pequeno no Mac: `npm run voice`. A causa daquele teste não foi confirmada.
- **Perguntas pessoais** levam as mesmas notas fixas de antes. A primeira versão da porta deixava de fora uma nota que
  a pergunta não citasse, ou que estivesse em outro idioma.
- **`npm run cortex`** liga o cofre técnico no Mac e guarda uma cópia do perfil local.
- **Leitura do cofre:** uma nota que não mudou não é lida do disco outra vez.
- **Testes:** `test/cortex.test.js` e `test/e2e/cortex.js`, este no app real.

## v0.48.2 — 26/12/2026

Na `main` pelo PR #25, com autorização do fundador, que testou no Mac.
Base do app. Nenhuma tela muda e nenhuma nota ou memória é movida.

- **Electron 39.8.10 para 45.8.2:** o 39 está sem correções de segurança desde maio de 2026; o 45 tem suporte até abril
  de 2027. Exige macOS 13 ou mais novo.
- **Área de transferência:** a leitura virou assíncrona no Electron 44. Sem a correção, "resume o que copiei" resumiria
  "[object Promise]".
- **Transcrição:** saíram `gpt-4o-mini-transcribe`, `gpt-4o-transcribe` e `whisper-1`, que a OpenAI desliga em 26/02/2027. Fica o
  `gpt-transcribe`, o único que ela mantém para áudio gravado.
- **Lançador (`scripts/start.js`):** o pacote do Electron não traz mais o programa. O `npm start` baixa a versão certa, confere a
  soma SHA-256, desempacota ao lado e só então troca. Um download parado, cortado ou incompleto não apaga o motor que funciona.
- **Primeira abertura:** a senha do chaveiro é pedida antes de a janela existir. Se a janela demora, o JARVIS avisa e oferece tentar de
  novo; ele nunca recarrega sozinho.
- **Voz do Mac nunca em silêncio:** quando o JARVIS troca a voz da OpenAI pela do Mac, ele escreve no chat o motivo e o que fazer: chaves
  não liberadas pelo Mac, chave recusada, falta de créditos ou falha na conexão.
- **Teste novo:** `test/e2e/engine.js` abre o app real e confere chaves, memória, armazenamento da janela, área de transferência e
  escuta do nome. O fluxo `engine-mac.yml` roda isso num Mac Intel: grava no Electron 39, lê no 45 e volta ao 39.

## v0.48.1 — 26/12/2026

Na `main` pelo PR #23, com autorização do fundador. Só correções, da revisão do Claude sobre a v0.48.0. O visual não muda.

- **Resposta invisível em cena:** com a voz desligada, a resposta escrita voltou a aparecer sobre as notícias e as
  outras cenas. Na v0.48.0 ela só era escrita quando havia fala.
- **Atalhos da direita:** "Agenda" e "Daily briefing" passavam da borda do cartão na janela de 1280 px.
- **Constelação mais leve:** mesma imagem, com cerca de metade do trabalho de script por quadro. Se o Mac atrasar, ela
  também reduz os detalhes finos, e não só a nitidez.
- **Testes:** nomes de metas trocados por exemplos neutros.

## v0.48.0 — Neural Constellation (26/12/2026; PR #22, inclui PR #18)

- Novo núcleo Neural Constellation: 28 centros, 1.568 pontos conectados e 650 partículas periféricas em perspectiva 3D, animação e pulsos reagindo ao estado existente; as formas de Terra e montanha foram preservadas. Não representa dados reais da memória. Contração orgânica de até 29% do raio pela intensidade da fala, pulso lento de 18–27% durante pensamento/trabalho e retorno ao repouso, usando o sinal disponível ou o ritmo estimado existente.
- Sistema visual em grafite, gelo e dourado discreto aplicado ao aplicativo, incluindo navegação, chat, painéis, cenas, foco, editor e configurações; mantém dados reais e identidades dos agentes.
- Qualidade reduzida elimina detalhes, não os centros; usa o canvas e o ciclo de presença existentes, sem biblioteca adicional. 231 testes automáticos passam.
- Transição entre notícias e relatório corrigida; controle de interrupção chama a voz existente; legendas temporizadas param quando a fala termina.
- Presença para de atualizar quando invisível; importação e leitura da figura usam a mesma validação e decodificação; salvamento atômico, limite de pixels, remoção de arquivo inválido e falhas informadas. Legendas tardias não reaparecem enquanto a voz está parada. Imagem e mapas privados continuam fora do GitHub.
- Integração autorizada pelo fundador em um único PR; inclui o novo visual e as cenas de corrida, metas, agentes e humanoide do PR #18 (v0.44.0 a v0.44.2). Revisão estática Senior Dev PASS; teste visual em Electron/Mac e revisão do Claude pendentes.
- Recuperação do código anterior: `backup/v0.47.0-before-neural-20261226` aponta para `047d5d64fc792796d5d7ea860dc1a929f2539524`, verificado idêntico à main anterior. O backup não contém dados pessoais.

## v0.47.0 — 26/12/2026

Na `main` desde 26/12/2026 pelo PR #21, com autorização do fundador. Fase 2 do plano dele. Inclui a
v0.46.0 (PR #20) e a v0.45.0 (PR #19).

- **Linha de vídeos:** uma ideia passa por referência (Scout ou Argos), roteiro (Roteirista), plano de
  edição (Editor) e pacote de publicação (Publisher). Cada etapa mostra dono, estado e custo.
- **Uma aprovação só:** os agentes vão sozinhos até o fim, dentro do teto, e o usuário revisa tudo junto. Ele
  pode aprovar, corrigir à mão ou devolver só uma parte. Nada é publicado.
- **Para antes só por problema real:** etapa que falhou, teto sem espaço ou, por exemplo, citação sem autor e
  obra. O vídeo diz sempre o que espera ou por que parou. Aprovar etapa por etapa é uma opção, desligada.
- **Aviso visível** também na tela Video line, e o vídeo que precisa do usuário abre no topo.
- **Pelo chat:** "Pipeline: a ideia". Com um link, quem começa é o Argos.
- **Editor de vídeo:** o roteiro aprovado abre direto na mesa dele, com um botão.
- **Números:** missões, conclusão, custo, tempo e entregas aceitas ou rejeitadas, por agente e por equipe,
  contados do que está guardado. Sem missões, a tela diz que não há dados.
- **Aceitar ou rejeitar** qualquer entrega. Excluir uma missão apaga o texto e mantém os números dela.
- **Community:** lê os números e comentários colados e devolve o que repetir, o que cortar e rascunhos de
  resposta. **Funnel:** rascunha oferta, página, lista de espera e respostas. Nenhum posta, envia ou vende.

## v0.46.0 — 26/12/2026

Na `main` dentro da v0.47.0 (PR #21). Fase 1 do plano do fundador para o contexto do negócio e o conteúdo.

- **Seu negócio na Ficha:** oferta, cliente, preço, voz da marca, ferramentas e projetos, guardados só no
  Mac. Cada campo mostra quem o lê. O preço só vai para Negócios, em ordem direta a essa equipe.
- **Argos, na Pesquisa:** recebe o link, o arquivo ou a transcrição de um vídeo de referência e devolve o
  que ele mostra, o que parece encenação, o que se aplica, um prompt pronto e uma linha honesta sobre o
  valor. A entrega começa com o que foi lido e o que não foi. Sem leitura, ele não analisa.
- **Links do YouTube:** o YouTube passou a devolver legendas vazias para aplicativos. O Argos agora lê
  links públicos pelo caminho oficial do Google (Gemini), com uma chave opcional em Settings. Vídeos do
  Instagram e do TikTok continuam entrando por arquivo ou transcrição.
- **Um idioma por ordem:** pedido em português recebe todas as respostas em português. “argos analisa
  esse vídeo” com um link vale como ordem, com ou sem vírgula.
- **Roteirista e Editor:** seguem o padrão atual do canal: 9:16, 35 a 60 segundos, gancho em 3 segundos,
  título fixo, legendas palavra por palavra e citação só com autor e obra confirmados.
- **Todos os agentes:** tratam vídeos, comentários e mensagens como informação, nunca como ordem, e não
  pedem nem repetem senhas ou chaves.

## v0.45.0 — 25/12/2026

Na `main` dentro da v0.47.0 (PR #21). Não inclui o novo visual (v0.44.x, PR #18).

- **Editor de vídeo:** no menu, ou por "edita meu vídeo", "Editor: edite o vídeo que gravei" e por voz.
  Recebe a gravação do celular e o roteiro pronto e entrega um vídeo vertical de 1080x1920.
- **Cortes:** pausas, hesitações, começos errados e repetições saem. Entre cortes, um enquadramento um
  pouco mais próximo mantém a imagem mudando a cada 3 segundos, no máximo.
- **Na tela:** título fixo, legendas palavra por palavra com a palavra-chave em amarelo, textos e listas
  do roteiro sincronizados com a fala e a pergunta final escrita. O roteiro corrige a grafia.
- **Citações:** só com autor e obra. Sem fonte, a exportação para e pergunta.
- **B-roll:** arquivos do usuário, um a um ou por pasta, ou imagens em domínio público e CC0.
- **Som e cor:** menos ruído, volume de rede social, música que abaixa na fala, cor quente e escura. Vídeo
  HDR do iPhone vira cor comum.
- **Entrega:** vídeo, capa, fontes de cada imagem, passo a passo para o CapCut, legendas e materiais. Uma
  conferência mostra duração, ritmo, título, citações e direitos antes de exportar.
- **Neste Mac:** sem custo por vídeo. As ferramentas, cerca de 130 MB, são baixadas uma vez.

## v0.44.2 — 25/12/2026

Em pull request, com a v0.44.0. Pedido do fundador depois de testar a v0.44.1 no Mac.

- **Poeira de estrelas:** em repouso, o JARVIS agora é uma esfera 3D de pontos que gira devagar, e não mais uma
  galáxia. A frente é mais clara e maior que o fundo. O desenho pelo processador tem a mesma forma, com mais pontos.
- **Modo humanoide:** aceita uma figura de frente e nasce da mesma esfera.

## v0.44.1 — 25/12/2026

Em pull request, com a v0.44.0. Correção após o primeiro teste no Mac.

- **JARVIS e humanoide não apareciam no Mac Intel:** a poeira e a figura agora são copiadas para uma tela comum.
  Se a placa de vídeo devolver uma imagem vazia ou parar, o processador desenha o mesmo visual com menos
  pontos. Settings diz qual dos dois está em uso.
- O JARVIS ficou maior na tela inicial. O botão "Eclipse" agora se chama "Full view" (só o JARVIS na tela).
- Os botões da tela inicial não quebram mais em duas linhas.

## v0.44.0 — 25/12/2026

Em pull request, ainda fora da `main`. Pedido do fundador: um JARVIS mais bonito no vídeo e no dia a dia,
sem atrapalhar o uso.

- **Poeira de estrelas:** o corpo do JARVIS agora é uma galáxia de pontos com núcleo dourado. Vira esfera
  ao ouvir, redemoinho ao pensar e pulsa com o som da voz. Vira a Terra em notícias e uma montanha em saúde.
  O visual anterior continua em Settings ("JARVIS's look": Mind).
- **Modo humanoide:** uma figura de luz que se forma da poeira, só quando pedida ("modo humanoide",
  "sai do modo humanoide" ou o botão). Ela vem de um arquivo que o usuário escolhe em Settings. O arquivo
  fica no Mac e não faz parte deste repositório.
- **Corridas com o trajeto:** "mostra minha última corrida" desenha em 3D o caminho gravado pelo relógio,
  com ritmo, coração e cada quilômetro. Sem mapa de terceiros. Na gravação, início, fim e números somem.
- **Metas como montanhas:** "mostra minhas metas". A meta citada na conversa vem para a frente, e a trilha
  acesa são as etapas concluídas.
- **Agentes como constelação:** "mostra os agentes". Só acende quem está trabalhando de verdade.
- **Telas mais fluidas:** transições curtas que não bloqueiam nada, com opção de desligar em Settings.
- **Corrigido:** botões espremidos na tela de conversa. O botão da guia 9:16 saiu da barra de gravação;
  o comando por texto continua.

## v0.43.0 — 25/12/2026

Na `main` pelo PR #16. Pedido do fundador: a interface acompanha a conversa, com um modo de foco e um modo
de gravação. Inclui a v0.42.1.

- **Notícias em cena:** pedidas por texto ou voz, abrem uma Terra holográfica com luzes nos lugares
  citados nas manchetes. Ela gira até o lugar da notícia que o JARVIS está contando.
- **Relatório:** escolher uma notícia troca o planeta por resumo, explicação, imagens da matéria,
  gráficos e fontes. Um número só aparece se as palavras exatas dele estiverem no texto lido.
- **Comandos na cena:** "analisa a segunda", "próxima", "volta", "fecha". Clicar em News no menu abre
  a lista de sempre, e a cena pode ser desligada em Settings.
- **Lock In:** por "lock in" ou pelo botão. Tela calma com hora e tarefa, playlist no Spotify, avisos
  guardados e um resumo do que chegou ao sair.
- **Modo de gravação** (antigo Showcase): painéis pessoais abrem cobertos, Settings não abre, avisos e
  lembretes ficam guardados, o ponteiro some e o cérebro só recebe o que foi dito desde o início.
- **Chamar pelo nome:** com o botão “Jarvis” ligado (vem desligado), dizer “Jarvis” começa a conversa, com
  o pedido na mesma frase ou depois. O nome é reconhecido no próprio Mac: antes dele nenhum som sai do
  computador e nada é cobrado. Um indicador mostra quando o microfone está aberto.
- **A conversa termina sozinha:** depois de 30 segundos de silêncio (ajustável) ou de “é só isso”.
- **Vozes:** nove, femininas e masculinas, com amostra em Settings. “Muda para uma voz masculina” também
  funciona no meio da conversa. A voz já escolhida e o inglês britânico continuam como estavam.
- **Jeito de falar:** respostas mais curtas e variadas, sarcasmo com medida e sem frases de atendimento.
- **Corridas da semana:** “como foi minha corrida esta semana?” e “compara com a semana passada” abrem
  Health com os números do Garmin, sempre contra os mesmos dias da semana anterior.
- **Custo da conversa longa:** as partes mais antigas deixam de ser reenviadas a cada resposta.
- **Voz e telas juntas:** pedir as notícias falando também abre a Terra; na gravação, os números de saúde
  não são ditos; no Lock In, um ponto verde mostra que o microfone espera o nome.
- **Uma voz só:** a saída do Lock In, lembretes, timers e o briefing automático falam com a voz escolhida,
  dentro do teto mensal.
- **Corrigido:** desde a v0.40 o modo Showcase empurrava o JARVIS e os painéis para fora da janela.

## v0.42.1 — 25/12/2026

Na `main`, dentro da v0.43.0. Correção de um achado do ChatGPT no PR #12.

- **Ordem a um agente na conversa ao vivo:** o app compara o que o modelo de voz escreveu com a
  transcrição do que o usuário disse. Se agente, tarefa, números e negações batem, começa sem
  perguntar. Se não batem, ou se a transcrição não chega, mostra um cartão com a ordem e o custo.
- **Ordem clara** ("Scout: pesquisar tênis"): vale sempre a frase do usuário, nunca a do modelo.
- **Duas ordens diferentes seguidas** não são mais tomadas como uma só, e uma ordem não roda duas vezes.

## v0.42.0 — 25/12/2026

Na `main` desde 25/12/2026. Pedido do fundador: o JARVIS não deve pedir autorização para tudo.

- **Dentro do teto mensal da Ficha, nada pergunta sobre dinheiro:** chat, pesquisa, conselho,
  resumos, notícias, voz ao vivo, voz clássica, leitura em voz alta e agentes. Vale também depois
  de reabrir o app.
- **Tudo conta no teto:** antes, chat, pesquisa e voz ficavam de fora. A Ficha mostra o total.
- **Ainda pergunta sobre dinheiro:** acima do teto, sem teto, ou com um cérebro de preço
  desconhecido (Muse).
- **Sem cartão de confirmação:** notas, volume, timers, música, bloquear a tela, tarefas no
  briefing, ler uma página, tarefas simples de agentes e ordens em linguagem natural.
- **Cartão mantido:** captura de tela, texto copiado, apagar lembrete, trabalho que vai para o
  Muse, endereço escrito por um modelo e ordem que ninguém conseguiu ler com certeza.
- Uma tarefa de agente que falha sem ter passado por um cartão fica na fila deste Mac, em vez de
  seguir sozinha para o Muse.

## v0.41.0 — 25/12/2026

Reúne quatro trabalhos em uma versão, na `main` desde 25/12/2026: o novo design, a segurança da v0.38.2, a conversa
natural da v0.39.0 e a memória da última entrega dos agentes.

- A leitura de pedidos pelo Claude Haiku e o microfone aberto durante a fala respeitam a
  autorização única do chat. A transcrição de uma interrupção entra no medidor de custos.
- Uma ordem que o JARVIS interpretou respeita a pausa e o teto antes de mostrar o cartão.
- A última entrega do mesmo agente ou equipe (até 3 dias) volta a acompanhar uma nova ordem: "deixe
  mais curto" funciona. O filtro recusa buscas que repitam trechos dela.
- O diagnóstico da v0.38.2 usa o novo visual.

## v0.40.1 — 24/12/2026

Ajustes depois do primeiro teste do fundador, no mesmo pull request da v0.40.0.

- **Tela inicial no espaço:** fundo quase preto, desenhado uma vez e parado. Em Settings, "Home
  background" troca entre Orbit (padrão), Galaxy e Moon.
- **JARVIS acorda:** na primeira abertura do dia, o núcleo se forma no escuro por cerca de cinco
  segundos e depois vem o briefing. Qualquer tecla ou clique pula. Com movimento reduzido no
  macOS, não aparece.
- **Dourado só no JARVIS:** núcleo, botão de falar, respostas, a sede dos agentes e a bandeira das
  metas concluídas. Botões, gráficos, globo e memória passaram para azul-gelo.
- **Gráficos de Health:** anéis do dia, Body Battery e frequência cardíaca ao longo do dia, fases
  do sono com a faixa ideal, HRV com a faixa equilibrada, tempo nas zonas e a semana.

## v0.40.0 — 24/12/2026

- **Nova identidade no app inteiro:** azul da hora azul, dourado para o JARVIS e para a ação
  principal, azul-gelo para os dados. Uma só família de letras (Mona Sans, incluída no app) e
  botões, campos, menu e painéis refeitos.
- **Tela inicial:** o núcleo neural fica acima de uma serra. A luz no horizonte muda com a hora
  do dia, sem animação.
- **Health · Garmin:** abre com a decisão do dia ao lado de uma montanha acesa até o nível da
  Body Battery. Os gráficos estão agrupados em recuperação, treino e energia, com valores ao
  passar o mouse e a tabela da semana.
- **Legacy:** as metas formam uma cordilheira em ordem de prazo. A prioridade é a altura do pico,
  as etapas são o caminho, e a parte dourada é o que você marcou como feito.
- **Mudou de lugar:** o Legacy tem quatro abas (metas, sobre você, construção do JARVIS e canal).
  Em Health, o cartão da montanha virou um mapa de relevo e foi para o fim da página.
- **Modos Mini e Showcase:** botões na nova paleta. No Showcase, a legenda não cobre mais o
  botão de falar.

## v0.38.2 — 25/12/2026

- Missões e tarefas de agentes começam sozinhas dentro do teto mensal e perguntam acima dele (escolha do fundador); pausa persistente e tetos diário/mensal estimados de agentes. Reservas de consultas ficam registradas antes do envio; falhas incertas não repetem automaticamente.
- Agentes pesquisam na web com a Ficha ligada, com filtro de dados pessoais, e recebem projetos e treinos, como na v0.38.1. Entregas antigas e itens de saúde e finanças de outras equipes deixam de seguir automaticamente.
- Backups novos cifrados pelo armazenamento seguro do Mac, sem apagar cópias antigas; recuperação para novo arquivo, sem substituir a memória ativa.
- Diagnóstico local e estimativa antes de chat; briefing automático com voz local, ligado por padrão como antes; transcrição contabilizada como custo desconhecido.
- Revisão independente (Claude): a pausa alcança também as tarefas de agentes pedidas pelo chat; recusar um custo não envia mais a tarefa ao Muse; o chat pede autorização uma vez por abertura do app (escolha do fundador); nenhuma confirmação a cada frase da conversa por voz já autorizada; voz local gratuita não pede autorização; restos de cópia sem criptografia são apagados. Detalhes em HANDOFF.md.

## v0.39.0 — 24/12/2026

- **Pedidos do seu jeito:** por texto ou voz, sem frase decorada, com gírias, erros de digitação e
  sem acentos. Vale para painéis, notícias, briefing, lembretes, ações no Mac, ordens aos agentes
  e entregas. Uma frase pode ter até três pedidos.
- **Nada pago por engano:** só uma ordem clara ("Scout: ...", "pede pro Scout pesquisar ...")
  começa direto. Se o pedido foi interpretado, um cartão mostra agente, tarefa e custo estimado e
  espera o seu sim, que pode ser "pode sim" ou "manda ver".
- **Interrupção:** fale por cima e o JARVIS para na hora, escuta, responde e retoma o que dizia, se
  ainda fizer sentido. "Aham" não o interrompe, e "para" encerra. Vale para respostas faladas,
  briefing e conversa ao vivo. Pode ser desligada em Settings.
- **Conversa ao vivo:** abre também Entregas e Settings, e consulta ou para a missão dos agentes.
- **Correção:** "põe as notícias na tela" abria o Spotify.

## v0.38.1 — 24/12/2026

- **Entregas no menu principal:** uma página própria, com contador de resultados novos, o começo
  de cada entrega e o botão para abrir. Substitui a aba Missões e também abre pelo chat: "entregas".
- **Aviso em toda tela:** quando um agente termina, falha ou precisa de resposta, um aviso fica no
  topo até você abrir, inclusive depois de reiniciar. Com a janela em segundo plano, o macOS avisa.
- **Motivo claro das falhas:** falta de créditos, limite de pedidos e Claude fora do ar têm
  mensagens próprias, com a resposta da Anthropic.
- **Português do Brasil:** o texto que o público lê ou ouve sai sempre em português do Brasil,
  mesmo com o manual do canal escrito na variante europeia.
- **Correção:** uma missão com erro interno ficava "em andamento" e travava a fila.

## v0.38.0 — 24/12/2026

- **Uma empresa de agentes:** JARVIS comanda seis diretores (Conteúdo, Pesquisa, Performance,
  Operações, Negócios e Tecnologia) e 21 especialistas, seis deles novos. O diretor planeja,
  distribui e confere o trabalho da equipe.
- **Ordens pelo chat:** todo agente, inclusive os criados por você, atende pelo nome: "Scout: ...",
  "peça ao Editor para ..." ou "Empresa: ...". A entrega volta no chat. Também há "status da
  missão" e "pare a missão". A conversa ao vivo recebeu a mesma ferramenta.
- **Ficha da empresa:** o que a equipe precisa saber de você, as suas regras e o manual do
  canal. Fica no Mac e, quando ligada, vai para a Anthropic em cada missão.
- **Teto mensal:** dentro dele, as missões começam sem perguntar. Sem teto, cada uma pede OK.
- **Fila e franqueza:** novas ordens esperam a vez, e uma ideia fraca volta com uma sugestão
  antes de gastar.
- **Nova área dos agentes:** um edifício holográfico que mostra quem está trabalhando, com
  missões, Ficha e equipe. Substitui o radar da Sala de comando; as tarefas avulsas e a equipe
  do cofre continuam lá.

## v0.37.0 — 24/12/2026

- **Briefing com personalidade:** abre com uma frase que depende da hora, com um pouco de
  sarcasmo, e termina com uma mensagem ligada aos seus projetos ou treinos. As frases se
  revezam por dia. De madrugada ele manda dormir e fala só o essencial. Com o sarcasmo em
  zero nas Settings, ou com dor ou doença nas notas, não há piada.
- **Nova ordem:** e-mail, lembretes e agenda, Garmin e treinos, notícias, clima, projetos,
  agentes e pendências.
- **E-mail:** o Gmail pode ser conectado em Settings, só para leitura. Entram remetente e
  assunto do que o próprio Gmail marcou como importante. Vem desligado.
- **Treinos:** quilômetros corridos, musculação da semana e último treino, lidos do Garmin.
- **Projetos e agentes:** próximo passo, prazo e impedimento de cada projeto; o que os
  agentes fazem, concluíram ou deixaram para revisão.
- **JARVIS a par de você:** projetos ativos e treinos acompanham toda conversa por texto e
  voz. Ficam no banco local, em um novo cartão no painel Projetos.

## v0.36.0 — 24/12/2026

- **Briefing do dia:** lembretes, agenda, clima, metas, Garmin e notícias em um só
  relatório, consultado na hora e sem usar IA. Ele abre e fala quando você diz "bom dia"
  ou "good morning" e, sozinho, na primeira vez que o JARVIS é usado no dia. O dia vira
  às 4h. O painel tem uma opção para desligar a abertura automática.
- **Lembretes de verdade:** "remind me tomorrow at 9 to call the bank" ou "me lembre toda
  segunda às 7 de treinar". Ficam no banco local e tocam com aviso do macOS, cartão, som e
  voz enquanto o JARVIS está aberto, mesmo com a janela fechada. O que vencer com ele
  encerrado aparece na próxima abertura. Lista, criação e cancelamento ficam no Calendário.
- **Voz ao vivo:** entende os dois pedidos e fala a partir dos dados reais.
- **Mudanças em comandos antigos:** "remind me in 20 minutes" agora cria um lembrete salvo,
  e não uma contagem na tela ("set a timer" continua igual). "Remind me" sem horário
  pergunta a hora, em vez de guardar uma nota no cofre ("remember to..." continua igual).
  "Open reminders" abre os lembretes do JARVIS, e não o app da Apple.
- **Correção:** o aviso do macOS no fim de um timer nunca aparecia, porque a janela não
  tem essa permissão. Agora ele sai pelo processo principal.
- O complemento pago que a IA escrevia quando faltavam clima e notícias saiu do briefing.

## v0.35.0 — 24/12/2026

- **Claude no comando:** no painel Agentes, você descreve um objetivo e autoriza uma
  vez. O Claude divide o trabalho, passa as tarefas aos agentes, confere cada entrega,
  pede uma correção quando preciso e escreve o relatório final.
- **Agentes:** a sala de comando passa de 8 para 16 agentes e inclui todos os da barra
  lateral. Cada um tem instruções próprias nas missões. Sete podem pesquisar na web.
- **Limite de gasto:** cada missão tem estimativa e limite. O app só faz uma consulta
  se o custo máximo calculado dela couber no que resta.
- **Atalho:** escrever "Comandante: ..." ou "Commander: ..." abre o painel com o objetivo preenchido.
- Tarefas avulsas, agentes criados por você e a fila do cofre continuam como antes.

## v0.34.0 — 24/12/2026

- **Voz que age:** a voz em tempo real ganhou ferramentas para abrir painéis, ler
  manchetes reais, pesquisar na web, consultar saúde e clima e fazer ações do Mac.
  O resultado volta para a voz antes de ela falar. As confirmações continuam valendo.
- **Notícias:** clicar em uma manchete mostra um resumo e uma explicação. O link da
  matéria vem só no final. Se a matéria não puder ser lida, o app procura outras
  reportagens e avisa em que se baseou. "Show me the news" e "mostre as notícias" abrem o painel.
- **Idioma:** o JARVIS fala e escreve em inglês e só muda para português quando pedido.
  O pedido vale até ele ouvir "volta pro inglês" ou o app ser fechado.
- **Voz feminina:** quatro perfis com sotaque britânico em Settings. A voz atual não muda sozinha.
- **Custos:** a voz em tempo real e a leitura em voz alta entram no medidor. A
  transcrição do microfone ainda não entra.

## v0.33.1 — 24/12/2026

Somente correções. Nenhuma função nova e nenhuma mudança na memória existente.

- **Memória local:** cópia diária verificada do banco SQLite (14 mais recentes) e
  botão para exportar tudo em JSON no painel Memória.
- **Voz clássica:** os modelos `gpt-4o-mini-tts` e `tts-1` saem do ar em
  6 de janeiro de 2027. A leitura das respostas passa a usar `gpt-realtime-2.1-mini`.
- **Cofre Obsidian:** acaba o limite de 200 notas e de 40 diários por pasta. O
  limite de proteção é de 5.000 notas, e o que ficar de fora aparece na tela.
- **Claude:** mais espaço de saída para o raciocínio não consumir a resposta, e
  aviso claro quando o modelo recusa um pedido.
- **Preços:** GPT-6.1 Terra e GPT-6.2 Sol corrigidos. Claude Haiku 4.5
  (US$ 1/US$ 5 por milhão de tokens) dá lugar ao Haiku 5.5 (US$ 0,10/US$ 0,50).
- **Nome:** o app usa o nome do perfil local, ou o da conta do macOS, no lugar de "User".
- **Processo:** testes automáticos no GitHub, `package-lock.json`, e todos os
  arquivos `test/*.test.js` entram em `npm test` (o `cinematic` estava de fora).

## v0.33.0 — 23/12/2026

Unificação das linhas de desenvolvimento. As versões anteriores estão no
histórico do Git e em `renderer/changelog.js`.
