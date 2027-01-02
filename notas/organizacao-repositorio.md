Regras lidas em: f4ee93d89cd82d6c3984a910232309db342d3c81

# Organização da linha canônica — 02/01/2027

**Quem:** ChatGPT; correções do Claude em 02/01, a pedido do Leonardo. **PR:** 58. **Base:** `f4ee93d89cd82d6c3984a910232309db342d3c81` (main, v0.51.2.4, após PR 56).

## Escopo e mudanças

- Uma referência canônica, documentação de entrada/estado atual, roadmap e mapa dos módulos.
- Corrigida a divergência dos documentos sobre o PR 56, que já entrou na main; PR 57 permanece isolado.
- Inventariadas 61 refs antes do PR 58: 38 ancestrais, 11 divergentes, uma de teste, dez backups e a main. As ancestrais saem do fluxo ativo por classificação documental.

## Correções depois da revisão de `69b1d4a` (Claude)

- Documentação de perfil, Gmail e recuperação da memória, que saíra do README, voltou em `docs/USO.md`, conferida no código.
- Calendário de volta à janela de 30/12 a 03/01 (confirmado pelo Leonardo em 02/01). O ROADMAP parte do texto da `main`.
- Confirmados por ele: segurança antes das melhorias de uso diário; sem Cedar, a resposta fica só escrita.
- SHA, PRs e comandos do Mac em um só lugar cada. Mapa completado; `ensaio/ci` marcada como nunca integrar.
- Quatro registros de entregas passadas saíram da raiz para `docs/historico/`.

## O que não muda

Nenhum código, teste, versão, dependência, configuração, dado pessoal, proteção, backup ou branch antiga.

## Arquivos

`README.md`, `AGENTS.md`, `PROJECT.md`, `HANDOFF.md`, `ROADMAP.md`, `docs/USO.md`, `docs/REPOSITORY.md`, `docs/historico/` (inventário e quatro arquivos movidos), esta nota.

## Provas e limites

- **Histórico:** em `bc9b139`, `npm test` falhou porque cinco arquivos de teste procuram frases no README; `69b1d4a` as devolveu. Os testes continuam presos a esse texto: soltar isso é um PR de código, à parte.
- **Neste commit:** os resultados vão no PR, com o SHA.
- **Não testado:** Mac Intel e app no Mac. Mudança só de documentos.
- **Só o Mac prova:** o SHA em uso, o perfil e a voz reais.

## Para o revisor

Quem corrigiu foi o Claude, que também havia revisado: esta correção não tem revisão independente. Conferir que o diff é só Markdown e que `docs/USO.md` bate com o código. Reverter por PR se necessário.
