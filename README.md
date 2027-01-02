# JARVIS — personal desktop assistant

JARVIS is a local-first desktop assistant for macOS, with voice, a daily briefing, personal memory, projects, health integrations and supervised agents. This public repository contains technical material only; keep private profiles, credentials, notes, vaults, databases and backups outside it.

## Current operational status

The canonical integration branch is **`main`**. The build entering supervised daily testing is **v0.51.2.4**, with PRs 54–56 integrated. The recorded operational code reference is [`f4ee93d`](https://github.com/leomota2710-hub/Jarvis-/commit/f4ee93d89cd82d6c3984a910232309db342d3c81); this does not prove which revision is running locally. Consult [HANDOFF.md](HANDOFF.md) for the latest evidence, limitations and pending work; [package.json](package.json) is the source of the version number.

- Supervised chat, briefing and Cedar within the configured budget and sharing permissions are the operational scope.
- Paid live voice and autonomous missions are not cleared for this period. Zero or invalid spending ceilings block paid use; without the permitted Cedar voice, replies remain written.
- Mock/CI results are not acceptance of live services, microphone, credentials or performance on the target Mac.
- The full Security Foundation is not complete. Do not treat this build as an unrestricted release.

## Start the installed app

For the existing authorized installation on macOS, open Terminal:

```sh
cd ~/Downloads/jarvis-main
git branch --show-current
git rev-parse HEAD
git status --short
node -p "require('./package.json').version"
npm start
```

Record any unexpected branch, SHA or local changes before running or updating. During supervised testing, do not pull, reset, change branches or install a new version without explicit agreement. Close the app normally when finished.

For a **new isolated development clone**: Node.js 20+ (see package.json), pinned Electron and dependencies. Install with `npm ci`, run `npm test`, then `npm start`. The launcher may download the matching Electron engine on first start. Do not copy private files into the clone.

## Where to go next

| Document | Purpose |
| --- | --- |
| [HANDOFF.md](HANDOFF.md) | Current state, operational reference, approval and pending validation |
| [ROADMAP.md](ROADMAP.md) | Priorities, milestones, gates and test schedule |
| [AGENTS.md](AGENTS.md) | Shared working rules for all development tools and assistants |
| [PROJECT.md](PROJECT.md) | Architecture and technical responsibilities |
| [Repository map](docs/REPOSITORY.md) | Source locations, branch classification and development flow |
| [CHANGELOG.md](CHANGELOG.md) | Version history, not a current operational certification |
| [Work notes](notas/README.md) | Evidence and constraints per PR |

## Engineering checks

```sh
npm test
npm run test:app
node scripts/version.js check
```

Tests use synthetic data. Paid agent-validation commands and live provider tests require explicit authorization. On Linux the app test needs a display (see AGENTS). Mac Intel is the target hardware; do not infer native acceptance from Linux results.

## Privacy and memory

- Keep personal configuration and API credentials local. See [MEMORY-BRIDGE.md](MEMORY-BRIDGE.md), [PERSONAL-NOTES.md](PERSONAL-NOTES.md), [CORTEX.md](CORTEX.md) and [EXECUTIVE-REVIEW.md](EXECUTIVE-REVIEW.md) for the relevant contracts.
- Local profile and recovery setup information in the previous README is preserved in [Git history](https://github.com/leomota2710-hub/Jarvis-/blob/f4ee93d89cd82d6c3984a910232309db342d3c81/README.md); older feature and spending descriptions are historical and must not override current HANDOFF or code.
- Never reset, replace or erase personal memory as part of updating the app. A rollback of source code is not a restore of personal data.
- Keep branch backups. Do not publish personal records or open security findings; report the latter in the private technical Cortex.

## Development

Branch from the verified current main. Open a draft PR, test it, receive an independent review of the exact SHA and request the owner's approval before integration. No experimental feature integration into the supervised test build. The existing history is retained; historical or divergent branches are not an alternative production line.

## Historical compatibility notes

These feature names and constraints are retained for historical traceability; current operational permissions are defined above, not by past release descriptions.

- Projects panel: local goals and milestone planning; illustrative tracking is never a measured readiness score.
- Clean front end + right rail (v0.15.0): configured weather, news, local schedule and agent roster; unavailable information is labelled.
- Second brain — Obsidian vault upgrade (v0.10.0): template notes, inbox capture, memory links and approved retrieval; no third-party code, skills or template text is installed or copied by that feature.
- Hands — computer control (v0.7.0): restricted local actions, explicit approval where required. Background and Drive are NOT AVAILABLE on Intel Macs and are not implemented on other architectures either.
- Preserve the previous local v0.32 installation if still available as a historical rollback reference, not the current operational baseline. Do not start it during this cycle or restore personal data from it.
