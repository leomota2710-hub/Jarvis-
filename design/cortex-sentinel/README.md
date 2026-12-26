# Cortex + Sentinel — isolated interactive design

**Status:** design prototype, not a feature release. PR #24, based on main v0.48.1 (`6574154`). Claude owns the Foundation and Cortex gate (PRs #25 and #26). Nothing in this directory loads into the JARVIS production renderer. No private information, model keys, private visual assets, network requests, real permissions, paid AI calls, or writes to the actual vault. All examples are visibly marked fictitious.

## Open

Open `preview.html` in a normal browser (on Mac, `open design/cortex-sentinel/preview.html` from the branch). No npm install is needed for the preview. Switch between Sentinel and Cortex. Cortex includes the graph, knowledge search, agent access view and weekly review; the Sentinel shows ranked examples, the explicit reason, dismissal, source health, briefing and simulated Lock In. Reset returns the initial fixtures. All actions disappear when the page reloads.

## Visual revision — Neural Atlas

Founder rejected initial Cortex circular map. Replaced with an organic, dark, depth-styled neural atlas: 26 actual synthetic records, 52 typed example relationships, five category filters, exact record selection, direct-reference navigation, and reduced visual clutter. Link colors and glow highlight the selected record; decorative background light is not a record. The Sentinel and existing review controls are unchanged. The previous prototype remains in the PR history (commit f2b70b6). Pending founder visual approval and real browser/Mac check.

## Design decisions

- Dark graphite/ice palette consistent with v0.48, amber for attention, violet for focus, no always-running animation. The depth-styled neural atlas is tied to actual example references; decorative background points are not memories.
- A single source of priorities across home (at most three), briefing, and Sentinel panel in production. A degraded or disconnected source displays status, not invented data. The user can inspect why an item ranks, dismiss it, or open its authorized internal destination. No background voice, spending, sends, publishing, or actions.
- Cortex extends the existing Memory section, not another storage system. Provenance is secondary visually, with a selected record showing author, origin, date, approval and scope. No raw personal content in showcase/recording mode. Map counts must equal the actual authorized records; only real explicit references or shared categories are drawn.
- Weekly review exposes change, source, risk and approval state. Bulk approval only eligible low-risk suggestions; sensitive/conflicting items need individual decision. Confirmation here is simulated. Permission changes in the real app require an explicit audited infrastructure flow; do not treat a note as permission.
- No decorative auto-motion. Support keyboard navigation, reduced motion and responsive layout; real browser visual/accessibility testing remains pending.

## UI contract against PR #26

Source: `CORTEX.md` in Claude's PR #26; respect the existing SQLite originals. Do not treat `memory-v1.sqlite` as a disposable index. Any later search index can be rebuildable; original documents/database need independent backup.

| UI purpose | Current contract / proposed requirement |
| --- | --- |
| Connection status | Existing proposed `jarvisAPI.cortex.status()` exposes technical connected/current/proposed/conflicts/unlabelled/log. Display disconnected/unknown separately from a zero count. Do not show personal note paths on camera. |
| AI context | `jarvisAPI.cortex.context({reader,query,agent,vaultPath})` is for model requests, **not** a generic UI browsing endpoint. Do not use it to populate a graph or change access. |
| Knowledge/map | Future authorized, paginated list and detail endpoint (ID, title, type, author, date, sanitized origin, state, scope, revision, explicit relations); not yet in PR #26. Personal vault read/view remains subject to existing controls. |
| Review | Future authorized pending-list, individually approve/reject, bulk only explicitly eligible IDs, revision/CAS check, audited decision result. Use existing Mnemosyne where compatible. A proposal does not become context before approval. |
| Technical records | PR #26 states: approved/proposed/withdrawn; `replaces` may point to a prior record; any ambiguous/conflicting chain must be excluded from model context until resolved. Authorship is declarative unless independently verified. |
| Agent permissions | Display effective infrastructure policy only; never let UI self-grant. Agent identity, source capabilities and allowed request scope must be decided/enforced outside the model. |
| Sentinel | Proposed read-only snapshot of signals: id, source, freshness, status, title, why, priority, due, safe destination (optional), dismissal state; same snapshot used in home, briefing and own panel. Sources without data return unknown/unavailable, not zero. Rules and daily caps belong in local engine; no paid AI. |
| Lock In | Observe actual existing focus state in production. Delay ordinary notices without flooding on exit. User-initiated viewing remains available. No change to macOS Focus/music/voice behavior in this PR. |

Names for future APIs are suggestions, not implemented promises. Agree contracts with Claude before editing renderer/app.js; isolate visual modules (cortex-ui.js, sentinel-ui.js) after his foundation merges. Avoid duplicating his services. Production must not import this fixture file.

## Verification

- `npm test`: 233/233 on the reconstructed v0.48.1 source snapshot (PR #22/#23 changed blobs refreshed from pinned main; selected related files independently SHA-verified). No network calls/real accounts. This is the existing app suite, not a test of the new integrations.
- `node --test design/cortex-sentinel/verify-logic.test.cjs`: 5 tests, 5 pass. Exercises actual inline JS with a minimal DOM stub (not real browser rendering).
- `node --check design/cortex-sentinel/verify-preview.cjs`: syntax check. Real browser test provided separately; local Chromium binary is absent, so it could not run here. On a machine with Playwright and Chromium, use `CHROMIUM_PATH=/path/to/chromium node design/cortex-sentinel/verify-preview.cjs`. No new app dependency.
- Independent Senior Dev static review PASS for isolated prototype and redesigned Atlas, with advice incorporated (neutral rejection state, removed unused variables, test sensitive approval and reset, opt-in disable sandbox only for special test environments; graph grouping, live counts and spacing for narrow screens). Screen layout/contrast/assistive technology and Mac performance remain unverified.
- PR #12 recheck: 9 old candidate checks fail on present v0.48.1; this is not nine confirmed product incidents. See GitHub comment for details. Do not merge old PR directly.
- PR #25/#26 focused review comments left: prevent automatic reload, quarantine conflicting notes (reproduced), enforce total context cap and clarify security boundary. Not production approval.

## Next acceptance gates

1. Founder approves design and confirms base app on Mac Intel.
2. Claude resolves review issues and merges Foundation/Cortex only with founder approval.
3. Rebase design scope on the then-current main, coordinate shared files with Claude.
4. Implement visual adapters using real contract and authorized data; do not ship synthetic fixtures in runtime.
5. Exercise offline, missing and stale sources, permission denial, recording, sensitive-review conflicts, sync/backup, Lock In, keyboard/mobile/Intel performance. Verify no real cost in local Sentinel processing. Senior Dev review, `npm test`, Mac acceptance and explicit founder merge approval.
