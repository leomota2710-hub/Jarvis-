# Regras de trabalho do JARVIS

Valem para o ChatGPT/Codex, o Claude Code e o Grok.
Este repositório é público: só código e documentação técnica.

## No começo de cada sessão

1. Leia este arquivo e o [HANDOFF.md](HANDOFF.md) na ponta da `main`. É a leitura obrigatória.
2. Veja a lista de PRs abertos (título, responsável e escopo).
3. Leia o resto só pelo escopo da tarefa:

| Se a tarefa toca | Leia também |
| --- | --- |
| Segurança, privacidade, gastos, chaves, memória, voz ou uma decisão anterior | `decisions/` e `incidents/` ligados ao assunto no `jarvis-cortex` (privado), inclusive em PRs abertos. Obrigatório. Um registro que aparece no `replaces` de outro não vale mais |
| Prioridade ou funcionalidade nova | [ROADMAP.md](ROADMAP.md) |
| Código | [docs/REPOSITORY.md](docs/REPOSITORY.md), [PROJECT.md](PROJECT.md) e o contrato da parte |
| Testes, voz, manutenção ou rollback | [docs/PENDENCIAS.md](docs/PENDENCIAS.md) |
| Uso no Mac | [README.md](README.md) e [docs/USO.md](docs/USO.md) |

4. Escreva na primeira linha da sua nota ou revisão: `Regras lidas em: <commit da main>`.

Sem acesso a algo que a tarefa exige, diga isso antes de começar. Não trabalhe de memória.

## Papéis

| Quem | Papel |
| --- | --- |
| Leonardo | Autoridade final: prioridades, gastos, autorizações, teste no Mac dele e entrada na `main` |
| ChatGPT/Codex | Arquiteto, designer, planejador e revisor independente |
| Claude Code | Construtor: implementação, correções e testes |
| Grok | Engenheiro de investigação: diagnóstico de bugs, análise de logs, pesquisa técnica e validações pontuais. O que achar vai por escrito no PR ou ao construtor |

Todas seguem o mesmo procedimento de branches, PRs e documentos. **Nenhuma IA considera a revisão do próprio trabalho uma revisão independente.**
No código do app, "Muse" é a IA da Meta, não o Claude.

## Antes de começar uma tarefa

1. Confira os PRs abertos e os arquivos que tocam.
2. Se outra IA já está na tarefa, não comece outra. Avise o Leonardo.
3. Sem conflito, abra um PR em rascunho com **tarefa, responsável, escopo e commit de referência**.
4. Investigação ou revisão sem código: um comentário no PR da tarefa, não um PR paralelo.

## Só com o OK explícito do Leonardo

- **Entrar na `main`.** O OK vale para aquele PR, no commit exato que ele aprovou. Teste verde, revisão técnica, aprovação anterior ou pedido de outra IA não autorizam. Se o commit mudar, pergunte outra vez.
- Gastar dinheiro, inclusive em testes pagos. Informe antes o custo e o limite.
- Publicar, enviar para fora, apagar dados, fechar PR de outra pessoa ou reescrever o histórico do Git.
- Mudar proteções, permissões ou regras do GitHub. Uma IA nunca desativa uma proteção, nem usa um navegador conectado à conta dele para isso.

Uma exceção que ele conceda vale só para aquele caso e não vira regra.

## Limites permanentes

- Nunca apague, substitua ou reinicie a memória pessoal.
- Chaves, dados pessoais e conteúdo de notas nunca entram aqui, nem em testes, exemplos ou logs. Use dados inventados.
- Falha de segurança aberta é descrita só em `incidents/`, no `jarvis-cortex`. Aqui, escreva apenas que há um registro lá. Depois de corrigida e integrada, pode ser explicada.
- Nenhuma função sai sem aviso. Nenhuma autorização obrigatória do app é removida sem decisão dele.
- Interface e inteligência ficam separadas: um redesenho não pode quebrar funções.
- O MacBook Pro Intel é a referência de desempenho.
- Não retome trabalho listado como suspenso no HANDOFF sem pedido do Leonardo.
- Não comece funcionalidades fora da ordem do [ROADMAP.md](ROADMAP.md).

## Como trabalhar

1. A única linha canônica é `main`. Crie uma branch nova a partir do SHA atual da `main`; não use backups, branches históricas, PRs divergentes ou cópias antigas como base. Exceções exigem justificativa, reconciliação e aprovação. Não mexa na branch de outra IA sem combinar. Durante o período de uso real, não atualize o build do Leonardo sem acordo específico.
2. Abra o PR em rascunho como em "Antes de começar uma tarefa", com o que vai mudar e os arquivos.
3. Durante o trabalho, o único documento de andamento que o PR muda é a própria nota, em [notas/](notas/README.md). Contratos técnicos mudam junto com o código deles.
4. `HANDOFF.md`, `ROADMAP.md`, `CHANGELOG.md` e o número da versão mudam em um último commit, quando chega a vez daquele PR, já sobre a `main` atual.
5. Peça a revisão com o commit exato, os resultados e os critérios. A revisão é publicada no PR e cita o commit.
6. **Qualquer commit depois da revisão, mesmo só de documentos, é verificado de novo contra o novo commit.**
7. Duas rodadas de revisão são o objetivo, não um limite para falhas materiais.

Para entregar uma versão, siga [.claude/skills/entregar-versao/SKILL.md](.claude/skills/entregar-versao/SKILL.md). Vale para todas as IAs.

## Testes

| Comando | O que faz | Custo |
| --- | --- | --- |
| `npm test` | Suíte inteira. Teste pulado, pendente ou cancelado é falha | Grátis |
| `npm run test:app` | Roteiros no app real, com dados inventados. No Linux, use `xvfb-run -a` na frente | Grátis |
| `node scripts/version.js check` | Confere se todos os arquivos têm a versão do `package.json` | Grátis |
| `npm run agents` | Testes por agente, com respostas gravadas | Grátis |
| `npm run agents:record`, `npm run agents:validate`, `npm run notes:try -- voice` | Rodadas com IA real | **Pago: exige OK** |

- O que não rodou, foi interrompido ou foi pulado não está aprovado. Escreva "não testado".
- Correção de defeito leva um teste que falha antes e passa depois. Não reduza a cobertura para ficar verde.
- `resultado`, no GitHub, só passa se `test` e `app` rodaram e passaram.
- `scripts/ci-areas.js` decide quando o Mac Intel do GitHub é necessário. Arquivo desconhecido conta como risco alto. `resultado-mac` vermelho por falta de máquina significa "não testado no Mac", e o Leonardo decide.
- Teste automático não substitui microfone, voz e funções nativas no Mac do Leonardo. Mudança nessas áreas exige esse teste na nota.
- Nunca invente resultado. Separe o que você executou, o que só leu e o que só o Mac prova.

## Onde está cada coisa

| Documento | Conteúdo |
| --- | --- |
| [README.md](README.md) | Entrada, comandos e limites atuais |
| [docs/USO.md](docs/USO.md) | Configuração local, cópias e recuperação |
| [HANDOFF.md](HANDOFF.md) | Porta de entrada: estado atual, em até 150 linhas |
| [docs/PENDENCIAS.md](docs/PENDENCIAS.md) | Validações, manutenção e rollback |
| [ROADMAP.md](ROADMAP.md) | Ordem e situação das entregas |
| [PROJECT.md](PROJECT.md) | Visão e arquitetura |
| [docs/REPOSITORY.md](docs/REPOSITORY.md) | Mapa do código, PRs, branches e inventário |
| [CHANGELOG.md](CHANGELOG.md) | O que cada versão mudou |
| [notas/](notas/README.md) | Uma nota por PR |
| `CORTEX.md`, `DECISIONS.md`, `SENTINEL.md`, `AGENT-EVALUATION.md`, `EXECUTIVE-REVIEW.md`, `PERSONAL-NOTES.md`, `video/README.md`, `wakeword/README.md` | Contratos de cada parte |
| [docs/historico/](docs/historico/) | Registros antigos. Não são instruções |
| `jarvis-cortex` (privado) | Decisões técnicas, falhas abertas, planos e procedimentos |

Com o Leonardo, escreva em português do Brasil, curto e com o resultado primeiro.
