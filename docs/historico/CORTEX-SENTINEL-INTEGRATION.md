# Cortex + Sentinel: integração v0.49.4 (PR #30)
Base de produção: v0.49.3, `53c22ffbaf1ee5f6b0cb39e5d2de26c5fc898d53` (Claude PR #29). Backup verificado em `backup/v0.49.3-before-atlas-20261226`. A branch de integração original partiu do PR #29 antes de o Claude o publicar; a árvore final parte da main atual, preservando o seu código e docs.
## Escopo
- `renderer/memory-atlas.js`, `dashboard-ui.js`, `app.js`, `cortex-sentinel.css`, `index.html`: Atlas real a partir das notas já autorizadas e status técnico via IPC existente. Não alterar gate, formatos ou notas.
- `renderer/sentinel-view.js`, `daybrief.js`, `main.js`, `app.js`: painel, status da agenda e briefing, atualização enquanto a tela estiver aberta, proteção de Showcase.
- `sentinel/ical.js`, `engine.js`, `rules.js`, `renderer/garmin.js`: prazos e limites de CPU, regras antigas não geram avisos, datas reais.
- Versão, changelog, documentação e testes. Design original do PR #24 preservado em `design/cortex-sentinel/` (protótipo isolado, sem carregar no app).
## Revisão e limites
Revisão independente do PR #29 pediu alterações; correções integradas e revisão independente da implementação PASS. Npm test 298/298. A variante de Mac não foi executada neste ambiente. Testar com cofres e integrações reais no Mac antes de declarar aceitação.
O fluxo semanal de aprovação e alteração de acesso não faz parte deste release. A memória pessoal e técnica permanece local/privada. Nenhuma figura privada, dado pessoal ou segredo é publicado. PRs históricos #12 e #14 não são reaplicados.
