> Arquivado do PR 36 (commit `864c232`, ChatGPT). A ordem de versões foi superada pelo ROADMAP. Continuam úteis os indicadores de sucesso, a fase de Business Intelligence e a lista "Não fazer agora".

<!-- original -->
# Executive Intelligence — plano estratégico

**Direção aprovada pelo fundador em 26/12/2026.** A sequência e os critérios abaixo dão forma à decisão; detalhes técnicos, metas quantitativas e liberações permanecem sujeitos a revisão e autorização.

## Resultado pretendido

O JARVIS deve ser um segundo cérebro e um sistema executivo que ajuda o fundador a atingir objetivos concretos. Não confundir mais funcionalidades, agentes, efeitos visuais ou testes aprovados com mais inteligência ou valor.

O ciclo operacional:

1. **Cortex:** recuperar decisões vigentes relevantes, origem e motivo; sinalizar conflitos, incerteza e dados insuficientes.
2. **Planejamento:** converter objetivos em prioridades, dependências e próxima ação mensurável.
3. **Execução:** escolher o agente adequado, respeitar as permissões e o teto, registrar entrega e evidência.
4. **Avaliação:** comparar entrega com critérios definidos antes da missão, identificar falhas, custo e intervenção humana.
5. **Aprendizado supervisionado:** propor mudanças em memórias, decisões ou instruções; só aplicar após aprovação. Reavaliar alterações e manter histórico.

## Ordem de trabalho

| Marco | Entrega | Critério de passagem |
| --- | --- | --- |
| v0.50.0 (concluída) | Cortex, decisões e histórico | PRs #34/#35, 333 testes, Mac aprovado pelo fundador |
| v0.50.1 | Agent Evaluation | Avaliações repetíveis de qualidade, segurança, adesão e eficiência, com gravações gratuitas e regressões identificadas |
| v0.50.2 | Agente Memória | Propostas rastreáveis, aprovação humana, revisão semanal, histórico e lixeira |
| v0.50.3 | Proteção de dados | Notas completas fora do renderer, fronteiras de autorização verificadas com dados fictícios |
| v0.51 | Executive Intelligence e autonomia supervisionada | Primeiro recomendações só de leitura; após verificação de segurança, missões agendadas e ações autorizadas dentro dos limites existentes |
| Fase posterior | Business Intelligence | Experimentos com objetivo, custo, resultado e evidência; decisões de continuar, pausar ou encerrar sob supervisão |

## Agent Evaluation: prioridade imediata

- Três cenários fictícios por cada agente atual; incluir o agente Memória quando existir. Cobrir tarefa típica, falha/ambiguidade e situação de decisão ou permissão.
- Avaliar qualidade e completude, relevância, adesão às decisões vigentes, isolamento de dados, formato, números inventados e respeito a autorização. Falha de segurança é bloqueadora, não compensada por nota alta.
- Incluir avaliações ponta a ponta do JARVIS, inicialmente em briefing, recuperação de decisão e missão. Não medir só unidades isoladas.
- Guardar versão/fingerprint das instruções, modelo, respostas gravadas, resultado esperado e resultado observado. Reexecução local gratuita; gravação paga somente com custo informado e autorização explícita. Distinguir estimativa e medição de tokens/custo.
- Expor qual agente entrega, qual falha, qual consome recursos e quais tarefas duplicam trabalho. Recomendar combinar, ajustar ou desativar agentes apenas com evidência. Não efetuar essas ações automaticamente.
- Baseline primeiro. O fundador aprova limiares de qualidade e custo após observar dados reais; não inventar notas, métricas ou resultados.

## Executive Intelligence: experiência proposta

Uma visão executiva de prioridades, não outro catálogo de painéis. Mostrar uma ou poucas ações de alto impacto, motivo, fonte, dependências, prazo e confiança. Detectar projetos sem progresso observado, tarefas repetidamente adiadas, objetivos competindo por capacidade, riscos, compromissos e desvios. Distinguir falta de atualização de falta de progresso; perguntar quando necessário. Sugerir próxima ação, eventual pausa ou replanejamento, sem modificar metas nem executar por conta própria.

A extensão deve melhorar briefing e rotina de revisão sem torná-los mais longos; detalhes ficam sob demanda. O agente deve verificar se o resultado aconteceu em vez de declarar sucesso por haver concluído uma tarefa. Só usar dados com acesso autorizado; informações pessoais permanecem no cofre pessoal/in-process apropriado.

## Indicadores de sucesso (baseline ainda não medida)

| Dimensão | Evidência recomendada |
| --- | --- |
| Utilidade | Entregas aceitas ou usadas; recomendações consideradas úteis; decisões apoiadas por fonte |
| Resultado | Objetivos com progresso verificável; diferença entre plano e realizado; pendências destravadas |
| Tempo | Estimativa informada ou medição do tempo poupado; intervenções e retrabalho |
| Qualidade | Testes de agentes e ponta a ponta; regressões; erros de fatos e tarefas incompletas |
| Segurança | Violações de autorização, exposição indevida, conflitos não resolvidos; incidentes são bloqueadores |
| Eficiência | Tokens, custo real quando disponível, custo/entrega aceita, latência no hardware de referência |
| Negócio | Experimentos com hipótese e métrica; distinguir receita, despesas e resultado líquido observados, sem estimar ganhos como realizados |

Não estabelecer percentuais fictícios. Registrar a origem e período de cada métrica; ausência de dados é desconhecido, não zero. Não guardar dados pessoais reais em código ou testes públicos. A decisão de gasto, publicação, envio, exclusão, alteração de permissão ou integração na main sempre exige as autorizações estabelecidas; memória aprovada não é autorização de ação.

## Responsabilidades e validação

Claude: contrato, dados, regras, segurança, testes e protótipo simples. ChatGPT: revisão independente, design e integração das interfaces. Fundador: priorização, aprovação das ações, avaliação de utilidade e testes no Mac. Cada etapa tem PR rascunho separado, evidências de teste e aprovação antes da main. Medir desempenho, evitar novas dependências pesadas e respeitar o hardware de referência. Os testes não são prova de que uma IA sempre responderá bem; repetir avaliações quando instruções ou modelos mudarem.

## Não fazer agora

Não ampliar continuamente o número de agentes, criar painéis sem finalidade, aumentar custo ou permitir ações irreversíveis só porque a arquitetura suporta. Primeiro comprovar que as funções existentes produzem valor e que o processo protegido controla a autonomia.
