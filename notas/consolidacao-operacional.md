Regras lidas em: 72b85caa81111f1fc7111d9c76120bf66eb80487

# Consolidação operacional

**Quem:** ChatGPT, Claude e Cursor. **PR:** 54. **Base:** main 72b85caa81111f1fc7111d9c76120bf66eb80487. **Candidato de código validado:** e6c5fa8376a12247e3e2e657deeb0410e25b655b.

## O que muda e por quê

Uma única linha de integração para as correções do PR 52 (ancestral do candidato), o candidato f10662d, o PR 53 (merge e935dfa) e as correções posteriores do PR 54. O objetivo é estabilizar os fluxos existentes, não liberar autonomia.

- Controles de orçamento, reservas ligadas ao pedido, credenciais e chamadas a provedores no processo principal; limite zero ou inválido bloqueia gasto. Permissões de compartilhamento separadas do orçamento.
- Ordens adiadas ou ambíguas não viram autorização imediata; não há agendador novo.
- Busca de memória mais seletiva, mantendo os controles de presença e de compartilhamento.
- Idioma inicial inglês com adaptação ao português brasileiro; voz falada Cedar. Se não puder falar, a resposta fica escrita. A voz ao vivo paga continua pausada.
- Avisos do Talk nas telas normal, Full e Mini; ajuste da Mini View e testes de regressão.
- Estabilização dos roteiros e da inicialização da guarda. Registro técnico específico no Cortex privado.

## O que não muda

Nenhum dado pessoal, cofre, backup, credencial real, teto real ou proteção do GitHub foi alterado pela consolidação. Sem release, chamadas pagas ou autorização de missões autônomas. Esta entrega não declara o contrato completo da v0.51.3 cumprido. Os PRs 48–51 são trabalho divergente a reavaliar, não incorporado automaticamente.

A versão proposta é 0.51.2.4: a 0.51.2.3 já identifica o trabalho divergente do PR 48, que continua em rascunho. Assim duas árvores diferentes não recebem a mesma versão. O número não implica release.

## Arquivos

O diff de código no candidato tem 77 arquivos (incluindo testes e notas anteriores). A nota de escopo do PR 52 e a nota do PR 53 permanecem como histórico. O último commit acrescenta esta nota e atualiza somente documentação e metadados de versão pelo script do projeto.

## Provas

- **GitHub, código e6c5fa8:** 734/734 unitários, sem pulados/cancelados, 14/14 roteiros; todos os três workflows verdes, inclusive motor e vídeo no Mac Intel. [Testes](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52890454085), [motor](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52890454077), [vídeo](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52890454124).
- **Claude, Linux:** 734/734 e 14/14 relatados no mesmo SHA.
- **ChatGPT, Linux Node 24.24.0, cópia isolada:** regressões do último delta falharam antes (0/2), passaram depois (4/4 com dois testes relacionados). [Revisão](https://github.com/leomota2710-hub/Jarvis-/pull/54#pullrequestreview-6569604691). O Claude revisou independentemente a correção de horário do briefing em cbdf333 e confirmou 27 fusos ([parecer](https://github.com/leomota2710-hub/Jarvis-/pull/54#pullrequestreview-6569542490)).
- **Mac do Leonardo, PR 53:** validações isoladas com dados fictícios, motor e vídeo; chaveiro simulado, Node 22 em vez de Node 20 no update, renderização por software. O teste manual sem rede dos avisos do Talk foi relatado como aprovado nos modos normal, Full, Mini e clássico. Não se trata de teste do SHA final.
- **Não testado:** perfil e chaveiro reais na troca do motor, microfone físico e conversa paga real no SHA final; desempenho prolongado, restauração real e missões autônomas. O aviso não fatal da busca de música e a recusa de notificação do sistema permanecem como observações.
- **Último commit de documentação/versão:** exige CI e conferência do SHA próprio antes da entrada na main. Os resultados acima pertencem ao SHA de código, não antecipam os do commit final.

## Riscos e como voltar atrás

GO limitado a uso supervisionado: chat, briefing e Cedar sob consentimento e orçamento do usuário; se sem teto válido ou voz indisponível, a resposta permanece escrita. NO-GO para a voz ao vivo paga, missões autônomas e liberação irrestrita. Não confundir melhoria de segurança com conclusão do contrato da v0.51.3. As pendências de segurança ficam no Cortex privado. Conservar a main anterior, as referências do candidato e os backups. Reverter por commit/PR, sem reescrever histórico nem restaurar dados pessoais automaticamente.

## Para o revisor

Conferir ancestrais, escopo da alteração, consistência do número da versão, CI do último commit, limites do uso supervisionado e OK explícito do Leonardo naquele SHA. Conferir os PRs divergentes antes de qualquer fechamento. Não há merge nesta nota.

## Texto da versão

Data: 2026-12-31
Quem: ChatGPT, Claude e Cursor, PR 54
App: Operational Readiness — guarded daily use and Talk feedback
Estágio: Operational Readiness, supervised daily use

- **Operação:** consolidação do candidato operacional, sem liberação de missões autônomas.
- **Gastos, credenciais e privacidade:** controles no processo principal, limites zero ou inválidos bloqueiam gasto, permissões de compartilhamento independentes.
- **Ordens e memória:** instruções adiadas não iniciam trabalho imediato; busca local mais seletiva e adaptação do idioma.
- **Voz:** Cedar é a voz falada; a voz ao vivo paga permanece pausada, e a resposta fica escrita quando Cedar não está disponível. O Talk informa o motivo nas três visualizações.
- **Estabilidade:** Mini View, inicialização da guarda e roteiros do app aprimorados.
- **Validação:** uso supervisionado, com limitações de perfil e voz reais; contrato completo da v0.51.3 continua pendente.
