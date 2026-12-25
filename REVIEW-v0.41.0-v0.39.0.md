# Revisão independente — v0.41.0 e v0.39.0

Base de produção: 432242cb29563a1c89eecb03cc91eed85c0fef00 (v0.41.0).
PRs analisados: #8, #9 e #11, no código unificado em main; PR #12 é candidato,
não uma nova versão de produção. PR #13 (Claude) trata autorizações separadamente.

## Escopo e método

- Conferência de HANDOFF, PROJECT e ROADMAP; comparação dos arquivos dos PRs e
  reconstrução da main a partir dos blobs públicos verificados por SHA.
- Revisão focada em interpretação de pedidos e ações do modelo, ordens, voz
  clássica e ao vivo, entrega anterior, dados Garmin, abertura do dia, Legacy
  e ligação dos módulos na interface. renderer/app.js somente leitura.
- Nada de dados reais, credenciais, requisições pagas ou modificações de memória
  persistente. Sem mudança de versão. Sem merge.
- Baseline: npm test, 120 aprovados.
- Candidato: npm test (Node 24.24.0), 129 aprovados, 0 falhas; 9 novos testes
  focalizados, além dos testes originais. A suíte usa dados sintéticos e transporte
  simulado. Não substitui teste no Mac/equipamentos ou provedores reais.

## Achados corrigidos no PR #12

| Prioridade | Defeito | Correção e evidência |
| --- | --- | --- |
| Alta | Eventos de resposta interrompida ou duplicada podiam reativar a fala, executar um tool call tardio ou contabilizar novamente o uso | realtime.js: identifica respostas interrompidas/finalizadas e uso já contado; descarta eventos do canal antigo. Teste simula nova resposta, delta e buffer atrasados, ferramenta antiga e uso duplicado. |
| Alta | Entrega anterior de uma missão multiequipe podia enviar o relatório inteiro a uma equipe que apenas contribuiu. A lista não garantia ordem por término nem excluía entregas canceladas/futuras. | commander.js: somente destinatário originalmente endereçado, estado done/partial, data válida nos últimos 3 dias, mais recente por término. Especialista recebe apenas trabalho aceito/em revisão, não relatório de outra equipe. Isso restringe a continuação automática de tarefas delegadas indiretamente: cite o trecho adequado quando necessário. |
| Alta | Ordens ambíguas após nome explícito e verbos que só coincidiam por prefixo podiam virar sure: true; atalho Reel vazio podia custar uma missão sem ideia | company.js: verbos de ordem completos, indicação de hipótese, adiamento, pergunta não imperativa ou comentário; Reel exige ideia. Atalhos claros e termos curtos continuam funcionando. Interpretadores e confirmações da aplicação não foram alterados. |
| Média | O classificador aceitava campos ausentes/não textuais e convertia destinatário vazio em JARVIS; ferramenta de voz aceitava número booleano ou texto como índice e podia cortar o pedido do agente | understand.js e voice-tools.js: campos obrigatórios do tipo correto, destinatário explícito, não truncar tarefa acima do limite, índice inteiro real. |
| Média | Espera de microfone dependia só da entrega de frames; eco acumulava limiar inclusive sem reprodução; perguntas repetindo parte da fala eram descartadas | bargein.js: relógio de espera/limite de gravação, limite da adaptação, limiar normal em pausa e preservação de perguntas que não são eco literal. Ainda exige teste com alto-falantes. |
| Média | Leitura Garmin podia assumir coluna errada ou zonas de outro esporte; amostras duplicadas contavam como medições distintas e horário local podia divergir do instante da atividade | garmin.js: descritores informados devem identificar colunas, usa zonas RUNNING/DEFAULT, deduplica e valida amostras; usa GMT explícito se disponível. Zonas continuam aproximações; testes não comprovam a forma real da API. |
| Baixa | Dia da abertura às 04:00 podia virar às 05:00 ou 03:00 na mudança do horário de verão | awaken.js: usa relógio/calendário local; teste com transições de horário. |

## Achados ainda abertos (coordenação necessária)

1. **Alta — ordem por voz pode divergir da autorização original.** Em
   renderer/app.js, handler order_agents: o parser valida turn.said como
   ordem clara, mas executa order obtida dos argumentos do modelo em vez de
   said. Exemplo sintético: usuário pede uma tarefa ao Scout; modelo propõe
   outro destinatário/tarefa. A deduplicação por tipo pode impedir repetição, mas
   não garante identidade da tarefa, especialmente com a ordem dos eventos
   invertida. Corrigir comparando destinatário e tarefa ou executar a ordem
   reconhecida do próprio usuário; se divergirem, não iniciar uma ação diferente
   automaticamente. Testar ambos os caminhos (tool primeiro/transcrição primeiro).
   **Não alterado:** app.js está reservado ao PR #13. Não aprovar a integração
   sem resolver ou aceitar explicitamente o risco.
2. **Média — deduplicação da voz entre ferramentas e transcrição:**
   voice-tools.js, createLedger, combina somente tipo/origem por 15 segundos;
   duas ordens diferentes próximas podem ser tomadas como a mesma. O conserto
   completo exige chave de turno e identidade do pedido em app.js; coordenar
   com Claude. Eventos de resposta duplicados no transporte já são tratados
   neste PR, mas não resolvem esse outro caso.
3. **Média — privacidade de busca:** filtro de texto de Company.leaks não
   impede paráfrases, e contexto particular já compartilhado com o provedor
   não pode ser revogado. Mudar política de compartilhamento não faz parte deste
   trabalho. Verificar com dados fictícios antes de ampliar autonomia.
4. **Validação necessária:** voz/microfone reais (eco, Bluetooth, troca de
   assunto, retomada, reconexão, eventos fora de ordem); custos confirmados
   pelo provedor; Garmin com permissão real nas três leituras opcionais,
   fuso e mudança de dia; Legacy em janela pequena e modo de filmagem;
   criptografia e desempenho no Intel. O teste relatado pelo fundador não
   discrimina estes casos. Não foi realizado novo benchmark ou teste Electron
   visual nesta revisão.

## Coordenação com PR #13

O PR #13 modifica realtime.js no cálculo e exportação de highestCost.
O PR #12 modifica eventos e estado do transporte; não altera função de
preços, aprovação ou teto. app.js, hq.js, intents.js,
agent-core-store.js, company-store.js e voice.js ficaram intactos.
As notas em HANDOFF e CHANGELOG foram acrescentadas em seções da v0.41.0,
não substituem o registro da v0.42.0. Quem entrar depois deve atualizar a
branch a partir de main, resolver eventuais conflitos e repetir a suíte.
