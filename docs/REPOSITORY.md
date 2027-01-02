# Mapa e organização do repositório

## Um único código canônico

- Repositório: `leomota2710-hub/Jarvis-`; integração somente pela `main`.
- Candidato operacional registrado em 02/01/2027: `f4ee93d89cd82d6c3984a910232309db342d3c81` (v0.51.2.4 após PR 56). Este é um SHA fixo da rodada, não uma afirmação de que o Mac esteja nele.
- Pasta oficial do Mac: `~/Downloads/jarvis-main`. Não use cópias antigas para auditoria ou desenvolvimento.
- Referências: [HANDOFF](../HANDOFF.md) para estado, [ROADMAP](../ROADMAP.md) para ordem, [AGENTS](../AGENTS.md) para regras, [CHANGELOG](../CHANGELOG.md) para histórico. [PROJECT](../PROJECT.md) é o mapa de arquitetura detalhado.
- O Cortex técnico privado é separado; memória pessoal e credenciais não pertencem a este repositório.

## Onde fica o código

| Local | Responsabilidade |
| --- | --- |
| `main.js`, `preload.js` | Electron, processos, IPC e fronteiras da janela |
| `renderer/` | Interface, voz, briefing, interação, layouts e orquestração do app |
| `guard/`, `provider-ops.js`, `credentials.js`, `credential-migrate.js` | Proteções, chamadas e credenciais |
| `cortex/`, `sentinel/`, `executive/`, `notes/`, `evaluation/` | Módulos especializados e contratos |
| `*-store.js`, `memory-*.js`, `vault-read.js`, `vaultappend.js`, `sync.js` | Persistência, memória, cofre e sincronização |
| `video/`, `wakeword/` | Módulos específicos de edição e ativação |
| `scripts/`, `test/`, `.github/`, `build/` | Inicialização, testes, CI, versão e build |
| `design/`, `cortex-template/`, `vault-template/` | Design e modelos (não são dados reais) |
| `notas/`, `docs/historico/` | Notas por PR e registros históricos; não são instruções concorrentes |

Não mover módulos durante a estabilização. Qualquer reorganização física futura deve provar imports, IPC, empacotamento, testes e rollback.

## Fluxo de branches

| Classe | Ação |
| --- | --- |
| `main` | Única integração; não reescrever; PR e aprovação no SHA exato |
| `backup/*` | Referências protegidas, preservar |
| Branch ancestral da main | Histórica, não usar como base; não apagar sem autorização específica |
| Branch divergente | Preservar e reavaliar intenção e delta em branch nova; nunca merge automático |
| PR ativo isolado | Trabalhar somente no escopo declarado; não alterar build da semana |

[Inventário completo de 02/01/2027](historico/branch-inventory-2027-01-02.md): 61 refs na captura (1 main, 10 backups, 38 ancestrais, 11 divergentes e uma de teste). Novos refs podem surgir; não reutilizar esta foto para exclusão.

## PRs a tratar

- **57:** correção de infraestrutura de testes no Mac Intel; ativo e isolado.
- **48–51:** pilha antiga de voz e uso diário divergente. Reconciliar requisitos e regressões na Security Foundation/Personal Intelligence; não integrar a pilha cegamente.
- **12:** referência de revisão; PR 47 absorveu casos comprovados. Preservar os achados restantes, não integrar a branch antiga.
- **14, 36, 41:** material de design/roadmap; intenções preservadas e documentadas. Não tratar como entregas prontas nem fechá-los sem autorização.
- **58:** organização documental sem mudança de versão. Revisão independente e aprovação específicas antes de entrar na main.

## Semana de teste versus desenvolvimento

O Mac de uso fica na revisão verificada da semana (01–07/01). A preparação da Security Foundation ocorre em branch isolada com escopo, análise de riscos e plano de testes; correções críticas só migram após nova aprovação e registro do SHA. Não executar chamadas pagas, liberar autonomia, ativar voz ao vivo paga ou alterar dados pessoais sem permissão específica.

Para comparar código ou relatar erro, registrar branch, SHA, estado da árvore, versão do app, Node/Electron quando relevante, comportamento esperado/observado e dados fictícios ou saneados. Não inventar resultados. Teste local privado, revisão e autorização têm funções distintas.
