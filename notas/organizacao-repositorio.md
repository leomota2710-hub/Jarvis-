Regras lidas em: f4ee93d89cd82d6c3984a910232309db342d3c81

# Organização da linha canônica — 02/01/2027

**Quem:** ChatGPT. **PR:** 58. **Base:** `f4ee93d89cd82d6c3984a910232309db342d3c81` (main, v0.51.2.4, após PR 56).

## Escopo e mudanças

- Uma referência canônica, documentação de entrada/estado atual, roadmap de 01–07/01 e mapa dos módulos.
- Corrigida a divergência dos documentos sobre o PR 56, que já entrou na main; PR 57 permanece isolado.
- Inventariadas 61 refs antes do PR 58: 38 ancestrais, 11 divergentes, uma de teste, dez backups e a main. As ancestrais saem do fluxo ativo por classificação documental.

## O que não muda

Nenhum código, versão, dependência, configuração, dados pessoais, proteção, custo, backup ou PR antigo. Nenhum ref preexistente foi apagado ou atualizado. Limites de uso e gates permanecem. A organização física dos módulos não faz parte deste PR; qualquer mudança futura requer justificativa e regressão.

## Arquivos

`README.md`, `AGENTS.md`, `PROJECT.md`, `HANDOFF.md`, `ROADMAP.md`, `docs/REPOSITORY.md`, `docs/historico/branch-inventory-2027-01-02.md`, esta nota.

## Provas e limites

- **Conferido pelo autor:** GitHub: main, merge PR 56, PR 57 aberto, lista dos nove PRs abertos antes do PR 58; comparação Git das 50 branches não protegidas com a main (38 atrás, 11 divergentes, uma à frente), dez backups protegidos.
- **Só lido:** contratos, notas de trabalho, registros pertinentes do Cortex técnico, package.json, launcher, regras de CI/versionamento. Os testes anteriores pertencem aos SHAs registrados em suas notas.
- **Não rodou:** suíte local e app no Mac. O checkout local não estava disponível; a tentativa de acesso Git falhou por certificado. Não se alterou validação TLS. A CI do PR e a revisão independente ainda são necessárias.
- **Só o Mac prova:** SHA real em uso, perfil e voz reais, estabilidade durante a semana.

## Para o revisor

Confirmar diff exclusivamente Markdown, versão e código idênticos à base, links e inventário, ordem e limites do roadmap, nenhuma alegação de certificação operacional. Pedir aprovação explícita do fundador no SHA final. Reverter documentação por PR se necessário; nunca restaurar dados pessoais.
