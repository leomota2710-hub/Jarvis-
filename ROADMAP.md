# Planejamento

Prioridades definidas pelo Leonardo. Estar na `main` não é o mesmo que estar confirmado no Mac dele: a tabela separa os dois.
Cada entrega tem PR próprio em rascunho, revisão independente e OK dele para entrar. O estado do dia está em [HANDOFF.md](HANDOFF.md).

## Ordem atual (02/01/2027)

1. **Operational Readiness — em andamento:** uso supervisionado da v0.51.2.4 (PRs 54–56; referência de código `f4ee93d`), validar no Mac e registrar os dias efetivos de uso. PR 57 trata separadamente a instabilidade dos testes. Não avançar o build do ensaio sem acordo.
2. **Security Foundation — próxima etapa:** conferir a proteção da main e dos backups e concluir/validar a v0.51.3 (3A, 3B e 3C). Controles operacionais já estão no candidato; o contrato completo, a voz ao vivo e a segurança de uso irrestrito não estão aprovados.
3. **Personal Intelligence:** memória, contexto pessoal, briefing e refinamento do uso diário; só iniciar entregas novas após as prioridades anteriores.
4. **Development Studio:** preservar o design aprovado, iniciar somente depois das etapas anteriores e autorização específica.

Engineering Foundation (PR 44) e v0.51.2.2 (PR 47) já estão na main. A v0.51.2.4 entrou na main pelo PR 54, com os PRs 52 e 53; o PR 55 veio depois. O PR 56 foi integrado em 01/01/2027 (merge `f4ee93d`). O número distinto evita colisão com a versão 0.51.2.3 do PR 48, que não é a linha canônica. PRs 48–51 permanecem para reavaliação, sem merge automático. As entregas v0.51.4 a v0.51.10 não foram canceladas.

## Calendário operacional atualizado

| Período | Foco | Registro |
| --- | --- | --- |
| 01/01 | Conversação, microfone, Cedar | Realmente usado / evidência / pendência |
| 02/01 | Briefing e integrações | Idem |
| 03/01 | Memória e contexto pessoal | Idem |
| 04/01 | Tetos e permissões | Sem alterar tetos para teste pago sem autorização |
| 05/01 | Estabilidade e desempenho | Idem |
| 06/01 | Agentes em ambiente controlado | Sem autonomia nem gasto não autorizado |
| 07/01 | Relatório e avaliação operacional | GO condicionado / NO-GO, por evidência |

As datas são focos de avaliação, não resultados. A preparação técnica (inventário, desenho, ameaças e plano de testes da Security Foundation) pode avançar em paralelo, em branch própria. Nenhuma integração experimental entra na cópia da semana. O gate para iniciar entregas novas continua sendo evidência, revisão e autorização do fundador.

## Calendário histórico (decisão original de 27/12/2026)

| Quando | O que acontece |
| --- | --- |
| 28 e 29/12/2026 | Construção e correções |
| 30/12/2026 a 03/01/2027 | Janela planejada de Operational Readiness |
| 03/01/2027 | Relatório e avaliação conjunta, se houver dados suficientes |

O calendário não reduz critérios de segurança, revisão, teste ou aprovação. O uso supervisionado depende da versão aprovada; se começar depois, registrar os dias realmente utilizados. Não marcar o ciclo como concluído por calendário.

## Operational Readiness

Semana de uso real supervisionado do JARVIS (01–07/01, substituindo a janela planejada de cinco dias), para saber o que já funciona no dia a dia. O Leonardo avalia:

- qualidade do briefing;
- confiabilidade das integrações;
- memória e decisões;
- proatividade e acompanhamento dos objetivos;
- tempo economizado, como estimativa;
- desempenho no Mac Intel;
- facilidade de utilização diária.

Nesse período o uso é supervisionado: chat, briefing e Cedar dentro de orçamento e permissões; voz ao vivo paga e missões autônomas ficam fora. Ele usa uma versão estável, e as melhorias são feitas em branches separadas. As anotações ficam só com ele: aqui entram apenas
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
| v0.51.2.2 | Oito correções recuperadas do PR 12 (`notas/v0.51.2.2.md`) | Sim, PR 47 | Falta: microfone e conversa ao vivo |
| v0.51.2.4 | Consolidação operacional: PR 52, candidato e PR 53; melhorias de custos, privacidade, memória, idioma, Talk e Mini View | Sim, PRs 54–56 | PR 53: avisos verificados sem rede e ensaios isolados; PR 56: teste manual de tetos relatado, sem SHA local confirmado; perfil e voz no SHA final não validados integralmente |
| v0.51.3 | Security Foundation: concluir e validar o contrato 3A, 3B e 3C, além dos controles operacionais já implementados | Não concluída | - |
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
