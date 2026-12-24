# Release review — v0.33.1

- Fixes only; see CHANGELOG.md and HANDOFF.md for the change list and open points.
- Existing memory is never edited, replaced or restored by the update. The first
  start copies the database before any other statement runs on it.
- No real credentials, databases, private notes or personal profile are included.
- The private memory remote must be explicitly configured and match both fetch and push.
- Truncated or refused outputs cannot become accepted agent deliverables.
- Automated tests are necessary but do not validate real provider accounts,
  voice quality, macOS credential storage or rendering performance.
- Keep the previous local installation until on-device acceptance.
