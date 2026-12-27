# Planejamento

Prioridades definidas pelo fundador. Um item só é concluído depois do teste no Mac real.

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
`HANDOFF.md`. Cada entrega espera a autorização do fundador.

- [x] v0.50.0: registro de decisões (na `main`; contrato em `DECISIONS.md`)
- [x] v0.50.1: testes por agente (na `main`; aprovada pelo ChatGPT e conferida pelo fundador no Mac; 25 agentes gravados; contrato em `AGENT-EVALUATION.md`)

## Próxima versão: Executive Intelligence (v0.51)

Ciclo central: objetivo, recomendação, execução, evidência, resultado e aprendizado. O sucesso é medido por resultados comprovados, não pela
quantidade de agentes ou missões. Plano na terceira versão, depois de duas revisões do ChatGPT. **A v0.51.1 e a v0.51.2 estão na `main`; as outras esperam.**
As antigas v0.50.2 e v0.50.3 viraram as entregas 1, 2 e 6.

- [x] v0.51.1: histórico de memórias, lixeira, revisão semanal e cofres autorizados (na `main`; contrato em `EXECUTIVE-REVIEW.md`)
- [x] v0.51.2: notas pessoais fora da janela (na `main`; contrato em `PERSONAL-NOTES.md`)
- [ ] v0.51.2.1: correção de segurança, o microfone não autoriza decisões por voz (PR em rascunho; contrato em `DECISIONS.md`)
- [ ] v0.51.3: chat, chaves de API e autorizações de gasto no processo principal (3A, 3B e 3C); sem contabilização, nenhum pedido pago
- [ ] v0.51.4: objetivos com evidências e resultados
- [ ] v0.51.5: motor de missões independente da interface
- [ ] v0.51.6: agente Memória, que só propõe
- [ ] v0.51.7: recomendações estratégicas, só leitura
- [ ] v0.51.8: supervisão efetiva, com os dois níveis atuais
- [ ] v0.51.9: avaliação de ponta a ponta e painel de resultados
- [ ] v0.51.10: missões agendadas, só com especialistas, começando com uma

Cada entrega tem PR próprio em rascunho, testes de segurança, revisão independente, teste no Mac e autorização do fundador para a `main`.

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
   - [ ] Fase 3: avaliação por agente (v0.50.1, na `main`), agente Memória (v0.51.6) e missões agendadas dentro do teto (v0.51.10)
   - [ ] v0.45.0: Editor de vídeo no Mac (na `main`, dentro da v0.47.0; falta testar com uma gravação real)
   - [ ] Dados reais para Performance e Operações
