---
name: entregar-versao
description: Passo a passo para entregar uma versão ou um PR do JARVIS, da nota à entrada na main. Use ao preparar, revisar, versionar ou integrar um PR deste repositório.
---

# Entregar uma versão

Vale para todas as IAs. As regras estão em `AGENTS.md`; aqui está só a ordem.

## 1. Começar

1. Leia `AGENTS.md` e `HANDOFF.md` na `main` e os PRs abertos; o resto, pelo escopo (tabela no `AGENTS.md`).
2. Confirme que a entrega é a próxima do `ROADMAP.md` e que o Leonardo a autorizou.
3. Crie a branch a partir da `main` atual, copie `notas/MODELO.md` para `notas/<assunto>.md` e abra o PR em rascunho com tarefa, responsável, escopo e commit de referência.

## 2. Construir

1. Para cada defeito, escreva antes o teste que falha.
2. Rode `npm test` e `npm run test:app` (no Linux, `xvfb-run -a npm run test:app`).
3. Se tocar voz, microfone ou funções nativas, descreva na nota o teste para o Mac do Leonardo, com dados inventados.
4. Teste pago só com OK, custo e limite.

## 3. Revisar

1. Peça a revisão no PR com o commit exato, os resultados, o que não rodou e os critérios de aceitação.
2. O revisor começa com `Regras lidas em:` e termina com bloqueadores, ressalvas e veredito para aquele commit.
3. Corrija e peça a conferência do novo commit. Ressalvas não bloqueantes vão para "Manutenção futura", no `HANDOFF.md`.

## 4. Quando chega a vez do PR

Um último commit, já sobre a `main` atual:

1. Junte a `main` na branch.
2. Se a versão muda, preencha "Texto da versão" na nota e rode `node scripts/version.js <versão> notas/<assunto>.md`. O script atualiza `package.json`, `package-lock.json`, a tela e os dois changelogs. Se um arquivo estiver fora do formato, ele não grava nada. Faça commit antes de rodar: os seis arquivos são gravados um a um, e um erro de disco no meio pode deixar parte deles na versão nova. Nesse caso, volte os seis com `git restore`, apague os `.new` e rode de novo. A versão que já está na `main` não é reescrita.
3. Atualize `HANDOFF.md` e `ROADMAP.md`. Tire do HANDOFF o que deixou de valer.
4. Rode os testes outra vez e peça ao revisor que confira este commit.

## 5. Entrar na `main`

1. Confira no GitHub: `test`, `app` e `resultado` verdes no commit exato. `resultado-mac` vermelho por falta de máquina é "não testado no Mac": diga isso ao pedir o OK.
2. Peça o OK do Leonardo com o número do PR e o commit. Sem a mensagem dele, pare aqui.
3. Confira de novo que o commit do PR é o autorizado e integre com `sha` fixo, para o GitHub recusar se algo mudou.

## 6. Depois

1. Confirme a versão e rode os testes na `main`.
2. Envie ao Leonardo só o comando para o Terminal, começando por `cd ~/Downloads/jarvis-main`.
3. Se uma falha aberta foi corrigida, registre no `jarvis-cortex` um novo registro com `replaces`.
