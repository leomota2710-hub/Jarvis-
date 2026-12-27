# Engineering Foundation

Regras lidas em: `8e21905` (ainda não havia `AGENTS.md`; valeram o `HANDOFF.md` e as mensagens do Leonardo de 27/12/2026)

**Quem:** Claude. **Base:** `main` `8e21905` (v0.51.2.1). **Plano aprovado:** PR 3 do `jarvis-cortex`. A versão do app não muda.

## O que muda e por quê

| Parte | Mudança |
| --- | --- |
| Regras | `AGENTS.md` vale para as duas IAs. `CLAUDE.md` só aponta para ele. `PROJECT.md` deixou de repetir regras |
| Estado | `HANDOFF.md` caiu de 1.206 para menos de 100 linhas. O antigo está em `docs/historico/` |
| Planejamento | `ROADMAP.md` separa "na `main`" de "no Mac do Leonardo" e traz a ordem nova |
| Versão | `scripts/version.js` leva a versão do `package.json` a todos os lugares. Um teste só confere todos |
| Notas | Uma nota por PR, modelo de PR e procedimento em `.claude/skills/entregar-versao/SKILL.md` |
| Testes do app | `npm run test:app` roda nove roteiros no app real, em todo PR. O job `resultado` só passa se `test` e `app` rodaram e passaram |
| Mac | `scripts/ci-areas.js` decide pelo conteúdo. Arquivo desconhecido chama os dois testes |

## O que não muda

Nenhum arquivo que o app executa: `renderer/`, `main.js` e os outros módulos não aparecem no diff. Do `package.json`, só dois comandos: `test:app` é novo, e `test` passou a falhar quando um teste é pulado, cancelado ou fica pendente. O plano previa só o comando novo; sem mudar o `test`, um teste pulado continuaria verde.

## Histórico preservado

`docs/historico/HANDOFF-2026-12-27.md` traz o endereço do original e o texto antigo. Nove linhas diferem, todas com a marca "trecho guardado em outro lugar" ou coladas nela:

| Linhas do original | Motivo |
| --- | --- |
| 36, 55, 719 e 720, 934 | Limite de segurança ainda aberto. Registrado em `incidents/`, no `jarvis-cortex` |
| 37, 44, 342 e 343 | Dado pessoal, ou indicação de onde ele está. Não foi copiado para lugar nenhum |

Isso evita repetir, mas não apaga: o original continua público no histórico do Git. O texto do PR 14 e o plano do PR 36 também foram guardados inteiros. Os dois PRs continuam abertos.

## Testes que saíram, um a um

Só conferências repetidas da versão e do changelog. As outras linhas desses arquivos continuam.

| Arquivo | Saiu |
| --- | --- |
| `handsmode`, `power`, `bridge` | Uma conferência do número da versão em cada |
| `panels` | O número da versão, em dois lugares. Continua exigindo um estágio atual |
| `neural-void` | O número na tela. Continua exigindo o botão |
| `secondbrain`, `rail` | O número e a lista fixa de títulos do changelog, repetida nos dois |

No lugar, `test/version.test.js` guarda as 86 entradas do app e os 37 títulos do `CHANGELOG.md` como estavam. É mais rígido que antes: nenhum texto antigo do app pode mudar, sair ou trocar de lugar.

## Provas

- **Executado por mim, em Linux:** `npm test`, 560 de 560, sem nenhum pulado. São os 536 da base, comparados pelo nome, e 24 novos. `npm run test:app`, nove de nove, em 62 segundos.
- **Versão:** provada em arquivos fictícios. Uma dependência com o mesmo número não muda, rodar duas vezes dá o mesmo resultado, e 12 arquivos fora do formato param tudo sem gravar.
- **Falha não vira aprovação:** roteiro quebrado, interrompido, preso, pulado e sem a linha final são recusados, com processos de verdade. Job com falha, cancelado, pulado ou sem resposta deixa `resultado` vermelho. Provado no script que decide e no GitHub (tabela abaixo).
- **Sem conflito em documentos:** duas branches fictícias, criadas juntas, entraram uma depois da outra em uma cópia local. Não garante ausência de conflito em código.
- **Só o Mac prova:** nada novo, porque o app não mudou.
- **Não rodou:** `edit` e `update` da v0.51.2.1 continuam pendentes. Este PR muda testes e workflows, então chama os dois; o resultado está nos testes do PR.

## Primeira revisão do ChatGPT: quatro bloqueadores corrigidos

[Revisão do `03d8933`](https://github.com/leomota2710-hub/Jarvis-/pull/44#pullrequestreview-6521191292). O Leonardo autorizou as correções e aprovou a mudança no `npm test`.

| Bloqueador | Correção | Teste |
| --- | --- | --- |
| Arquivo de teste vazio ficava verde. Lista de roteiros vazia também | `test/helpers/something-checked.mjs`: arquivo que termina sem nenhuma conferência falha. O executor recusa a lista vazia, e os nove roteiros de referência não podem sair | `test/app-run.test.js` |
| A versão podia estar em uma etapa antiga do painel. Tirar uma entrada antiga do changelog contava como "só a versão" | Exige uma única etapa atual, com a versão nela. "Só a versão" aceita apenas uma entrada mais nova no topo, ou outro texto na primeira | `test/version.test.js`, `test/ci-areas.test.js` |
| `main.js`, `preload.js` e outros arquivos compartilhados chamavam só o motor | Permissões, IPC, processos e build chamam motor e vídeo | `test/ci-areas.test.js` |
| Faltava a prova no próprio GitHub | Ensaio no [PR 45](https://github.com/leomota2710-hub/Jarvis-/pull/45), fechado sem integrar | Tabela abaixo |

O `test.yml` é o deste PR, com um defeito de propósito por vez:

| Ensaio | `test` | `app` | `resultado` |
| --- | --- | --- | --- |
| [Conferência que falha em um roteiro](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52107677783) | passou | **falhou** | **vermelho** |
| [Roteiro que nem começa e fica preso](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52107370288) | passou | **falhou**, por tempo esgotado em 4 minutos | **vermelho** |
| [Job `app` pulado](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52107392161) | passou | **pulado** | **vermelho** |
| [Teste pulado no `npm test`](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52107409340) | **falhou** | passou | **vermelho** |
| [Execução interrompida](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52107428389) | **cancelado** | **cancelado** | **vermelho** |
| [Sem defeito, `330b75d`](https://github.com/leomota2710-hub/Jarvis-/actions/runs/52107367420) | passou | passou | verde |

Os testes do editor de vídeo no Mac chamam os módulos diretamente. Eles não provam todo o caminho entre a janela e o processo principal: isso continua com o teste real do Leonardo.

Ressalvas da revisão: o texto das versões antigas do `CHANGELOG.md` agora também é conferido, e o script não reescreve uma versão que já está na `main`. A recuperação de um erro de disco está no procedimento de entrega. Continua sem ser uma gravação única, e isso está em "Manutenção futura", no `HANDOFF.md`.

## Riscos e como voltar atrás

- Um arquivo de teste que não usa o `assert` do Node conta como vazio e falha.
- `npm test` agora falha se a instrução de um agente mudar antes de gravar novas respostas. Antes, esse caso era pulado e ficava verde.
- Qualquer mudança em `renderer/` fora da voz conta como desconhecida e chama o Mac. É conservador de propósito.
- Para voltar, basta reverter o merge. Nenhum dado do usuário é tocado.

## Para o revisor

1. `AGENTS.md`: falta ou sobra alguma regra? Alguma frase permite entrar na `main` sem o Leonardo?
2. As nove linhas do histórico: algo sensível ficou, ou algo útil saiu?
3. `RULES` em `scripts/ci-areas.js`: algum arquivo de risco cai em uma área com menos testes?
4. `scripts/ci-verdict.js` e `test/e2e/run.js`: algum caminho em que algo que não rodou fique verde?
5. `build` em `scripts/version.js`: algum arquivo que ele possa estragar?
