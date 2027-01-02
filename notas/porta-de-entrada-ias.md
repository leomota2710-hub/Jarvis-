Regras lidas em: `0c3873381086046e613862bc83ebcef2826a9b17`

# Porta de entrada para as IAs

**Quem:** Claude. **PR:** 59. **Base:** `0c38733`.

## O que muda e por quê

Pedido do Leonardo em 02/01/2027: ChatGPT, Claude e Grok acharem o estado real lendo pouco, sem trabalho duplicado nem versão errada.

- `HANDOFF.md` vira porta de entrada: versão, candidato, o que foi validado no Mac, feito, em andamento, próximos passos, suspenso e pendências.
- `AGENTS.md`: leitura obrigatória são ele e o HANDOFF; o resto por escopo, com o Cortex obrigatório em segurança, privacidade e decisões; papéis, com o Grok; passos contra trabalho duplicado.
- `docs/PENDENCIAS.md` (novo): pendências, revisões que faltam, manutenção e rollback, copiados do HANDOFF.
- `docs/REPOSITORY.md`: classificação dos PRs abertos.
- `docs/historico/HANDOFF-2027-01-02.md`: o HANDOFF anterior inteiro, só com links ajustados.
- Skill de entrega, modelo de PR e modelo de nota seguem os mesmos papéis.

O `HANDOFF.md` muda aqui antes do último commit porque ele é o próprio assunto do PR.

## O que não muda

App, testes, versão, CHANGELOG, ROADMAP, proteções e branches. Nenhum PR foi fechado. A correção de leitura em voz continua suspensa.

## Provas

- **Executado por mim:** `npm test` 734/734, sem pulados; `node scripts/version.js check`; links relativos dos `.md`; cada linha do HANDOFF anterior presente no arquivado.
- **Só lido:** PRs abertos, notas e registros do Cortex.
- **Não rodou:** `npm run test:app` local (a CI roda); Mac. Mudança só de documentos.

## Riscos e como voltar atrás

Um resumo pode omitir um detalhe: o texto anterior está inteiro no arquivado. Voltar atrás: reverter o PR.

## Para o revisor

Conferir: o HANDOFF novo não contradiz o arquivado nem o Cortex; a classificação dos PRs; as ligações.
