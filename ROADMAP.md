# Planejamento

Prioridades definidas pelo fundador. Um item só é concluído depois do teste no Mac real.

## Objetivo estratégico aprovado: Executive Intelligence (26/12/2026)

O JARVIS existe para produzir resultados concretos, e não para acumular funcionalidades. O ciclo é: Cortex → planejamento → execução dos agentes → avaliação do resultado → aprendizado supervisionado. A prioridade é medir utilidade, qualidade, respeito às decisões, privacidade e eficiência antes de ampliar a autonomia. O plano operacional e critérios de aceitação estão em [EXECUTIVE-INTELLIGENCE.md](EXECUTIVE-INTELLIGENCE.md). A direção foi aprovada; os detalhes de implementação e os limiares de métricas continuam sujeitos a validação.


## Fase 1: estabilidade (atual)

- [ ] v0.38.2 (na `main`, dentro da v0.41.0; o fundador relatou que tudo funciona no Mac, sem detalhar cada item): autorizações, pausa, tetos de agentes, backups cifrados e diagnóstico local.

- [ ] v0.33.1: correções de memória, voz, custos e respostas (na `main`; o fundador relatou que tudo roda como esperado no Mac, sem detalhar cada item)
- [ ] Atualizar o Electron 39, sem suporte desde maio de 2026, em pull request separado (v0.48.2, na `main`)
- [ ] Validar Claude, ChatGPT, memória e War Room com contas reais
- [ ] Medir o desempenho no MacBook Intel
- [ ] Trocar os modelos de transcrição de reserva, que saem do ar em 26 de fevereiro de 2027 (v0.48.2, na `main`)
- [ ] Restaurar cópias da memória pelo próprio app
- [ ] v0.49.0: fundação do Cortex, com uma porta única para a memória (na `main`; contrato em `CORTEX.md`)
- [ ] v0.49.3: Sentinel, com Google Calendar só leitura e avisos por regras fixas (na `main`; calendário e aviso confirmados no Mac; contrato em `SENTINEL.md`)
- [ ] v0.49.4: Cortex Neural Atlas e painel Sentinel reais, hardening do calendário e teste de privacidade (PR #30; validar telas e comportamento no Mac).

- [ ] v0.36.0: briefing do dia e lembretes (na `main`; falta confirmar cada item no Mac)
- [ ] v0.37.0: briefing personalizado, Gmail, projetos e treinos (na `main`; falta confirmar cada item no Mac)

- [ ] v0.42.0: menos pedidos de autorização (na `main`; o fundador aprovou, sem detalhar cada item)
- [ ] v0.42.1: ordem por voz igual ao que o usuário disse (achado do PR #12; na `main`, dentro da v0.43.0)
- [ ] Revisão independente das versões da `main` listadas em `HANDOFF.md` (ChatGPT; v0.39.0 e v0.41.0 no PR #12)

## Direção: um registro das decisões do fundador (v0.50)

O JARVIS, os agentes, o Claude e o ChatGPT consultam as mesmas decisões, cada um só no que pode ver. Regras e divisão do trabalho no topo do
`HANDOFF.md`. A v0.50.0 já está na `main`; as entregas seguintes continuam em PRs rascunho, com aprovação individual.

- [x] v0.50.0: registro de decisões e interface Cortex (PRs #34/#35, 333 testes aprovados, fundador confirmou teste no Mac; contrato em `DECISIONS.md`)
- [ ] v0.50.1: Agent Evaluation — qualidade, respeito às decisões, permissões, regressões, custo e resultados; gravações gratuitas e rodadas pagas sob aprovação
- [ ] v0.50.2: agente Memória, lista semanal, histórico de versões e lixeira; aprendizado por propostas, sem alterar decisões ou instruções automaticamente
- [ ] v0.50.3: notas inteiras fora da janela do app e fronteira de segurança verificada
- [ ] v0.51: Executive Intelligence em modo de recomendação, priorização e missões agendadas supervisionadas; liberar ações autônomas apenas após segurança e avaliação comprovadas
- [ ] Fase posterior: Business Intelligence, experimentos e resultados verificáveis, com autorização para ações externas; expandir apenas se houver valor demonstrado

## Próximas fases

2. **Experiência cinematográfica:** demonstração de 60 segundos com notícias por voz.
   - [ ] v0.34.0: voz que age e notícias explicadas (na `main`; falta revisão e confirmar no Mac)
   - [ ] v0.43.0: notícias em cena, relatório, Lock In com Spotify e modo de gravação (na `main`; o fundador disse que a lista de teste funcionou, sem detalhar cada item)
   - [ ] v0.48.0: Neural Constellation, contração espacial, modo humanoide e cenas de corrida, metas e agentes (PR #22 inclui v0.44.0 a v0.44.2 do PR #18; integração autorizada, falta validação no Mac)
   - [ ] Cenas para os outros painéis (saúde, agenda)
   - [ ] v0.40.1: nova identidade visual, tela inicial no espaço, Health e Legacy redesenhadas (na `main`, dentro da v0.41.0; o fundador relatou que tudo funciona no Mac, sem detalhar cada item)
3. **Voz e comunicação:** voz feminina britânica, conversa em tempo real e ativação por voz.
   - [ ] v0.43.0: chamar pelo nome, vozes, conversa que termina sozinha e corridas da semana (na `main`; o fundador disse que a lista de teste funcionou, sem detalhar cada item)
   - [ ] v0.39.0: pedidos em linguagem natural e interrupção da fala (na `main`, dentro da v0.41.0; o fundador relatou que tudo funciona no Mac, sem detalhar cada item)
4. **Aplicativo nativo para Mac:** ícone, abertura sem Terminal e atualizações simples.
5. **Estúdio de conteúdo:** agentes de pesquisa, roteiro, edição e análise.
6. **Autonomia avançada:** agentes coordenados, com supervisão humana.
   - [ ] v0.35.0: Claude no comando dos agentes (na `main`; falta revisão e confirmar no Mac)
   - [ ] v0.38.0: empresa de agentes, com diretores, Ficha, teto e ordens pelo chat (na main desde o PR #7; o fundador testou no Mac)
   - [ ] v0.38.1: página Entregas e aviso em toda tela (na main desde o PR #7)
   - [ ] v0.46.0, Fase 1: contexto do negócio na Ficha, Argos e playbooks do canal (na `main`, dentro da v0.47.0; falta o teste completo no Mac)
   - [ ] v0.47.0, Fase 2: linha de vídeos com uma aprovação só no fim, números reais, Community e Funnel (na `main`; no Mac, só a primeira etapa rodou com IA real)
   - [ ] Fase 3: agente Memória e avaliação por agente (v0.50), missões agendadas dentro do teto (v0.51)
   - [ ] v0.45.0: Editor de vídeo no Mac (na `main`, dentro da v0.47.0; falta testar com uma gravação real)
   - [ ] Dados reais para Performance e Operações
