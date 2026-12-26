# Briefing refinement — PR #27 (draft)

## Scope
From main v0.48.2 (571c112), independently of Cortex/Sentinel. The three runtime files changed are `renderer/daybrief.js`, `renderer/dashboard-ui.js`, and `renderer/voice-tools.js`; tests in `test/daybrief.test.js` and `test/briefing-refinement.test.js`. No new provider, paid tool, permission, storage, dependency or model call. No app.js changes. Version unchanged until a coordinated release approved by the founder.

## Editorial behavior
- Weather and forecast, up to five distinct items from existing news feeds (two general, then business, technology and Brazil if available; fill from remaining valid headlines). Publisher context is a short excerpt, never generated facts. Dated/undated and cached readings are identified.
- Garmin's recorded metrics/training verdict comes third, immediately after news, in the panel, local speech and realtime instructions. Then today's calendar and important email (counts vs actually retrieved details), reminders, project/agent status, and a suggested next priority. Friday/Sunday reminders to review budget/week are generic suggestions, not account or calendar access. Keep full available details in the panel.
- Spoken report aims for about two minutes with populated data; no artificial minimum, no filler when a source fails. Missing sources summarized together, dated saved notes remain dated. The reduced small-hours report and public-only showcase constraints are preserved.
- Local composition and automatic local speech retain the RSS source language. Existing realtime voice is instructed to translate faithfully and never call story-explanation or additional paid tools for the briefing. Existing paid voice session costs are unchanged. No promise of live market quotes or any geographic coverage not actually present in the feeds.

## Validation
Base suite: 239/239. Updated suite: 249/249 (`npm test` on reconstructed, pinned main snapshot). Independent senior-dev review PASS after correcting incomplete Gmail counts, undated/stale weather/news labeling, sparse feeds, and timed reminder priority; 11/11 focused tests passed on re-review. Fixtures are synthetic. No real-Mac service/voice test performed.

## Integration
Review and coordinate with PRs #24/#26 (HANDOFF.md and CHANGELOG.md shared). Do not merge without founder approval. Acceptance: on Mac ask “Bom dia, JARVIS”; compare text, panel and speech against authorized real sources, check missing/stale behavior and source language, confirm no extra tool/API charge, confirm the normal memory and agents still work. Do not start a second app instance against the same local data.
