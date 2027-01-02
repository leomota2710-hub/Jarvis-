# Estado atual

Porta de entrada do projeto. Leia com o [AGENTS.md](AGENTS.md); o resto, só se a tarefa pedir. Atualizado em 02/01/2027.

## Versão certa

| O quê | Valor |
| --- | --- |
| Única linha de trabalho | Ponta da `main` |
| Versão | v0.51.2.4 (não é release publicada) |
| Candidato operacional (código do app) | `f4ee93d89cd82d6c3984a910232309db342d3c81` (PR 56). Depois dele, só documentos. Manter um candidato único |
| Validado no Mac do Leonardo | **Nenhum commit da v0.51.2.4 por inteiro** |
| Commit aberto hoje no Mac | Não confirmado |

Se o SHA ou a pasta do Mac divergirem, registrar antes de qualquer mudança. Preservar os dados dele.

Para conferir que a `main` ainda é o mesmo app (saída vazia = mesmo código):

```bash
git diff --name-only f4ee93d origin/main -- . ':!*.md'
```

**O que há de teste no Mac:**
- 01/01: ele relatou que salvar os tetos com a memória desligada funcionou. O commit aberto não foi registrado ([nota](notas/tetos-memoria-desligada.md)).
- 02/01: relato de pasta limpa em `f4ee93d` com a versão conferida ([PR 58](https://github.com/leomota2710-hub/Jarvis-/pull/58)). Não é validação do app.
- Antes da consolidação, no PR 53 (não no commit final): avisos do Talk sem rede, relatados como aprovados nos quatro modos ([nota](notas/consolidacao-operacional.md)).

## Concluído

- **v0.51.2.4** (PRs 52 a 56): orçamento, credenciais e chamadas a provedores no processo principal; limite zero ou inválido bloqueia uso pago; permissões de compartilhamento; ordens futuras ou duvidosas esperam um sim (não há agendador novo); inglês inicial com adaptação ao português do Brasil; busca de memória mais seletiva; Cedar como única voz falada, e sem ela a resposta fica escrita; Talk explica o bloqueio; tetos salvos mesmo com a gravação de memória desligada.
- **Antes:** v0.51.1 a v0.51.2.2 (memórias, notas fora da janela, decisões só por clique, oito correções). Tabela no [ROADMAP](ROADMAP.md), histórico no [CHANGELOG](CHANGELOG.md).
- **Documentos:** organização no PR 58; porta de entrada para as IAs no [PR 59](https://github.com/leomota2710-hub/Jarvis-/pull/59), integrado com o OK do Leonardo e sem revisão independente.

**Liberado:** conversa, briefing e Cedar, sob supervisão, nos limites e permissões dele. **Não liberado:** missões autônomas, voz ao vivo paga (pausada) e uso irrestrito.

## Em andamento

A lista viva são os PRs abertos; esta é a foto de 02/01.

| Tarefa | Responsável | Situação |
| --- | --- | --- |
| Uso real supervisionado, 30/12 a 03/01 | Leonardo | Relatório em 03/01. Registrar os dias realmente usados |
| [PR 57](https://github.com/leomota2710-hub/Jarvis-/pull/57): testes do app no Mac Intel | Claude | CI verde, sem revisão independente |

## Próximos passos, em ordem

1. Fechar o uso real e o relatório de 03/01. Não atualizar o Mac sem combinar.
2. Revisar o PR 57.
3. Security Foundation, v0.51.3 (3A, 3B e 3C). Não concluída.
4. Personal Intelligence: memória, briefing e uso diário.
5. Development Studio.

## Suspenso e o que não usar como base

- **Correção da conferência das leituras em voz alta:** suspensa pelo Leonardo em 02/01. Não retomar sem pedido dele. Há registro no `jarvis-cortex`.
- **PRs 48 a 51:** pilha divergente. Não integrar nem usar como base.
- **Outros PRs antigos e branches:** classificação no [mapa do repositório](docs/REPOSITORY.md). `ensaio/ci` quebra a CI de propósito. Não apagar branches nem `backup/*`, e manter as proteções da `main` e dos backups.
- **`docs/historico/`:** registros antigos, não são instruções.

## Pendências de validação

- **Mac:** conversa e microfone reais, chaveiro na troca do motor, contradição por voz, cofre verdadeiro, revisão semanal com o perfil dele.
- **IA ou contas reais:** linha de vídeos, Editor com gravação do iPhone, Argos, Community, Funnel e leituras novas da Garmin.
- **Medidas:** custo por hora de conversa, desempenho e temperatura no Mac Intel, eco.
- **Testes do app no Mac Intel:** falhas intermitentes; PR 57.
- **Revisão independente** de várias versões antigas.
- Lista completa, manutenção e rollback: [docs/PENDENCIAS.md](docs/PENDENCIAS.md). Falhas de segurança abertas: só no `jarvis-cortex`, em `incidents/`.
