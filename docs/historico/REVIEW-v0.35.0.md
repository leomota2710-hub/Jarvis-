# Release review — v0.35.0

> Lista da v0.35.0, mantida como registro. A situação atual está em `HANDOFF.md`, na seção "Onde estamos".

- Claude commands the agents, on top of v0.34.0 (voice tools, explained news and language rules); see CHANGELOG.md and HANDOFF.md for the change list and open points.
- Existing memory is never edited, replaced or restored by the update.
- Missions run only after one explicit authorisation with a model and a spending limit; agents have read-only web search and nothing else.
- Voice tools reuse the existing confirmation cards and never bypass them.
- No real credentials, databases, private notes or personal profile are included.
- The private memory remote must be explicitly configured and match both fetch and push.
- Truncated or refused outputs cannot become accepted agent deliverables.
- Automated tests are necessary but do not validate real provider accounts,
  voice quality, macOS credential storage or rendering performance.
- Keep the previous local installation until on-device acceptance.
