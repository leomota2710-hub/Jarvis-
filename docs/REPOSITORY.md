# Mapa e organização do repositório

## Um único código canônico

- Repositório: `leomota2710-hub/Jarvis-`; integração somente pela `main`.
- Commit de referência, estado e PRs abertos: [HANDOFF](../HANDOFF.md). Ordem: [ROADMAP](../ROADMAP.md). Regras: [AGENTS](../AGENTS.md). Versões: [CHANGELOG](../CHANGELOG.md). Arquitetura: [PROJECT](../PROJECT.md).
- Configuração local do Mac: [USO](USO.md).
- O Cortex técnico privado é separado; memória pessoal e credenciais não pertencem a este repositório.

## Onde fica o código

| Local | Responsabilidade |
| --- | --- |
| `main.js`, `preload.js` | Electron, processos, IPC e fronteiras da janela |
| `renderer/` | Interface, voz, briefing, interação, layouts e orquestração do app |
| `guard/`, `provider-ops.js`, `credentials.js`, `credential-migrate.js` | Proteções, chamadas e credenciais |
| `cortex/`, `sentinel/`, `executive/`, `notes/`, `evaluation/` | Módulos especializados e contratos |
| `*-store.js`, `memory-*.js`, `vault-read.js`, `vaultappend.js`, `sync.js` | Persistência, memória, cofre e sincronização |
| `mail-reader.js`, `spotify.js`, `system-voice.js`, `voice-log.js` | Gmail só leitura, Spotify, fala do macOS (recusada: só Cedar) e registro da voz |
| `local-profile.js`, `about-store.js`, `company-store.js`, `figure-file.js` | Perfil local, dados da Ficha e arquivo do humanoide |
| `quiet.js`, `single-instance.js`, `slow-start.js`, `diagnostics.js` | Silêncio no Lock In, instância única, janela que não carrega e diagnóstico |
| `video/`, `wakeword/` | Módulos específicos de edição e ativação |
| `scripts/`, `test/`, `.github/`, `build/` | Inicialização, testes, CI, versão e build |
| `design/`, `cortex-template/`, `vault-template/` | Design e modelos (não são dados reais) |
| `notas/`, `docs/historico/` | Notas por PR e registros de entregas passadas; não são instruções |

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

## Pilhas e branches a saber

- **PRs 48 a 51** são uma pilha: cada branch contém a anterior (48, 49, 50, 51). Reavaliar a ponta cobre todas; a 48 conflita com a `main`.
- **`ensaio/ci`** quebra testes e jobs de propósito, para provar a CI. Nunca integrar.
- A situação de cada PR está no [HANDOFF](../HANDOFF.md).

## Período de uso e desenvolvimento

Enquanto durar o período de uso real, o Mac fica na revisão verificada e as melhorias ficam em branches separadas.

Para comparar código ou relatar erro, registrar branch, SHA, estado da árvore, versão do app, comportamento esperado e observado, e só dados fictícios.
