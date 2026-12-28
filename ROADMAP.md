# Planejamento

Prioridades definidas pelo Leonardo. Estar na `main` não é o mesmo que estar confirmado no Mac dele: a tabela separa os dois.
Cada entrega tem PR próprio em rascunho, revisão independente e OK dele para entrar. O estado do dia está em [HANDOFF.md](HANDOFF.md).

## Ordem atual (27/12/2026)

1. Engineering Foundation, sem mudança no app (na `main`, PR 44)
2. Proteção da `main` e dos backups (ativa)
3. v0.51.2.2: correções recuperadas do PR 12 (na `main`, PR 47)
4. v0.51.2.3: leituras em voz alta iguais ao texto, em todo o app (PR 48)
5. Uso diário: A, respostas sobre o dia (PR 49), e B, interrupção, eco e tempos da voz (PR 50). O briefing simplificado é opcional: só entra se couber sem atrasar o teste
6. Corte na noite de 29/12 e Operational Readiness: cinco dias de uso real, de 30/12 a 03/01, com o que estiver aprovado. Nenhuma função nova entra nesse período
7. v0.51.3: chat, chaves e autorizações de gasto no processo principal (3A, 3B e 3C). A 3C reúne a voz única em um ponto só. Até lá valem os limites de hoje
8. Primeira etapa completa do novo briefing. O plano está no PR 4 do `jarvis-cortex`
9. Development Studio, preservando o design já preparado pelo ChatGPT, só se as etapas anteriores estiverem concluídas e validadas

**Voz única (decisão do Leonardo, 27/12/2026):** uma só voz natural da OpenAI, a Cedar original, em todo o JARVIS, com o mesmo timbre em português e inglês e a configuração em um só lugar. A voz do Mac continua como alternativa gratuita. A ElevenLabs fica de fora por enquanto, e nenhum limite de gasto aumenta.

**Design:** o atual fica como está até o fim dos cinco dias de uso.

As entregas v0.51.4 a v0.51.10 não foram canceladas. O lugar delas será definido com as próximas prioridades, depois da Operational Readiness.

## Calendário (decisão do Leonardo, 27/12/2026)

| Quando | O que acontece |
| --- | --- |
| 28 e 29/12/2026 | Construção dos itens 4 e 5, sem função nova depois da noite de 28/12. A terça-feira, 29/12, é só para testes no Mac e correções |
| 30/12/2026 a 03/01/2027 | Operational Readiness: cinco dias de uso real |
| 03/01/2027 | Relatório do Leonardo para o Claude e o ChatGPT, avaliação conjunta e próximas prioridades |

O calendário não reduz critério de segurança nem de teste, e nenhuma autorização é dispensada. O que não estiver concluído, revisado e
autorizado até 29/12 fica em branch, e o uso real começa com a última versão aprovada.

## Operational Readiness

Cinco dias de uso real do JARVIS, para saber o que já funciona no dia a dia. O Leonardo avalia:

- qualidade do briefing;
- confiabilidade das integrações;
- memória e decisões;
- proatividade e acompanhamento dos objetivos;
- tempo economizado, como estimativa;
- desempenho no Mac Intel;
- facilidade de utilização diária.

Nesse período ele usa uma versão estável, e as melhorias são feitas em branches separadas. As anotações ficam só com ele: aqui entram apenas
conclusões técnicas. O detalhe está em `architecture/`, no `jarvis-cortex`.

## Executive Intelligence (v0.51)

Ciclo central: objetivo, recomendação, execução, evidência, resultado e aprendizado. O sucesso é medido por resultados comprovados, não pela
quantidade de agentes ou missões. O plano está no PR 1 do `jarvis-cortex`. Os indicadores de sucesso e a lista "Não fazer agora" vêm do
[plano do PR 36](docs/historico/PR-36-EXECUTIVE-INTELLIGENCE.md).

| Versão | O que é | Na `main` | No Mac do Leonardo |
| --- | --- | --- | --- |
| v0.51.1 | Histórico de memórias, lixeira, revisão semanal e cofres autorizados (`EXECUTIVE-REVIEW.md`) | Sim | Testada com dados inventados; falta o perfil verdadeiro |
| v0.51.2 | Notas pessoais fora da janela (`PERSONAL-NOTES.md`) | Sim | Testada com notas inventadas; falta o cofre verdadeiro |
| v0.51.2.1 | O microfone não autoriza decisões por voz (`DECISIONS.md`) | Sim | Voz clássica testada com dados inventados; falta a conversa ao vivo |
| v0.51.2.2 | Oito correções recuperadas do PR 12 (`notas/v0.51.2.2.md`) | Sim | Falta: microfone e conversa ao vivo |
| v0.51.2.3 | Leituras em voz alta conferidas com o texto (`notas/v0.51.2.3.md`) | Com o PR 48 | Falta ouvir a voz verdadeira |
| v0.51.3 | Chat, chaves de API e autorizações de gasto no processo principal; sem contabilização, nenhum pedido pago | Não | - |
| v0.51.4 | Objetivos com evidências e resultados | Não | - |
| v0.51.5 | Motor de missões independente da interface | Não | - |
| v0.51.6 | Agente Memória, que só propõe | Não | - |
| v0.51.7 | Recomendações estratégicas, só leitura | Não | - |
| v0.51.8 | Supervisão efetiva, com os dois níveis atuais | Não | - |
| v0.51.9 | Avaliação de ponta a ponta e painel de resultados | Não | - |
| v0.51.10 | Missões agendadas dentro do teto, só com especialistas, começando com uma | Não | - |

As antigas v0.50.2 e v0.50.3 viraram as entregas 1, 2 e 6.

## Development Studio

Decisão do Leonardo em 27/12/2026, detalhada pelo ChatGPT no PR 41, que continua aberto. Não começa antes da sua vez. Cada fase tem plano e OK próprios.

1. **Terminals:** saída de processos existentes, só leitura, sem shell interativo.
2. **Development Studio:** terminais dos programas oficiais Claude Code e Codex, com projeto, contexto técnico e plano para aprovação.
3. **Autonomous Development:** plano, aprovação, construção, testes, revisão e entrega. Desligado por padrão. Se uma restrição não puder ser aplicada de verdade, não é liberado.

O gasto desses programas não passa pelo teto do app e precisa ser validado antes.

## Já entregue

| Versão | O que é | Na `main` | No Mac do Leonardo |
| --- | --- | --- | --- |
| v0.33.1 | Correções de memória, voz, custos e respostas | Sim | Relatou que funciona, sem detalhar cada item |
| v0.34.0 | Voz que age e notícias explicadas | Sim | Não confirmado |
| v0.35.0 | Claude no comando dos agentes | Sim | Não confirmado |
| v0.36.0 | Briefing do dia e lembretes | Sim | Não confirmado item a item |
| v0.37.0 | Briefing personalizado, Gmail, projetos e treinos | Sim | Não confirmado item a item |
| v0.38.0 | Empresa de agentes, com diretores, Ficha, teto e ordens pelo chat | Sim | Testada |
| v0.38.1 | Página Entregas e aviso em toda tela | Sim | Não confirmado |
| v0.38.2 | Autorizações, pausa, tetos, cópias cifradas e diagnóstico | Sim | Relatou que funciona, sem detalhar cada item |
| v0.39.0 | Pedidos em linguagem natural e interrupção da fala | Sim | Relatou que funciona, sem detalhar cada item |
| v0.40.1 | Identidade visual, tela inicial no espaço, Health e Legacy | Sim | Relatou que funciona, sem detalhar cada item |
| v0.42.0 | Menos pedidos de autorização | Sim | Aprovada, sem detalhar cada item |
| v0.42.1 | Ordem por voz igual ao que foi dito | Sim | Não confirmado |
| v0.43.0 | Notícias em cena, Lock In, modo de gravação, chamar pelo nome e vozes | Sim | Disse que a lista de teste funcionou, sem detalhar cada item |
| v0.45.0 | Editor de vídeo | Sim | Falta uma gravação real |
| v0.46.0 | Contexto do negócio, Argos e playbooks | Sim | Falta o teste completo |
| v0.47.0 | Linha de vídeos, números, Community e Funnel | Sim | Só a primeira etapa rodou com IA real |
| v0.48.0 | Neural Constellation, humanoide e cenas | Sim | Testada e aprovada, sem resultado item a item |
| v0.48.2 | Electron 45 e modelos de transcrição atuais | Sim | Relatou que funciona, sem detalhar cada item |
| v0.49.0 | Fundação do Cortex (`CORTEX.md`) | Sim | O recado chegou ao repositório privado |
| v0.49.3 | Sentinel, com Google Calendar só leitura (`SENTINEL.md`) | Sim | Calendário e aviso confirmados |
| v0.49.4 | Cortex Neural Atlas e painel Sentinel | Sim | Falta validar as telas |
| v0.50.0 | Registro de decisões (`DECISIONS.md`) | Sim | Testada e aprovada |
| v0.50.1 | Testes por agente (`AGENT-EVALUATION.md`) | Sim | Conferida; a aba Testes não aparece nas fotos |

## Falta fazer, sem data

- Validar Claude, ChatGPT, memória e War Room com contas reais
- Medir o desempenho no MacBook Intel
- Restaurar cópias da memória pelo próprio app
- Revisão independente das versões listadas em `HANDOFF.md`
- Cenas para os outros painéis (saúde, agenda)
- Dados reais para Performance e Operações
- Aplicativo nativo para Mac: ícone, abertura sem Terminal e atualizações simples
- Demonstração cinematográfica de 60 segundos com notícias por voz
- Estúdio de conteúdo e autonomia avançada, com supervisão humana
- Ideia guardada do PR 14: áudio próprio do Lock In, sem Spotify
- Business Intelligence, depois da Executive Intelligence (PR 36)
