# JARVIS — personal desktop assistant

JARVIS is a local-first desktop assistant for macOS, with voice, a daily briefing, personal memory, projects, health integrations and supervised agents. This public repository contains technical material only; keep private profiles, credentials, notes, vaults, databases and backups outside it.

## Current operational status

The only integration branch is **`main`**. The version in supervised daily use is **v0.51.2.4** ([package.json](package.json) is the source of the number). [HANDOFF.md](HANDOFF.md) holds the reference commit, what is approved, the limits and what is still unproven.

- Supervised chat, briefing and Cedar, within the configured budget and sharing permissions.
- Cedar is the only spoken voice; without it or without budget, replies stay written. A zero or invalid spending ceiling blocks paid use.
- Paid live voice and autonomous missions are not cleared. The Security Foundation is not complete.
- Mock and CI results do not prove live services, microphone, credentials or performance on the target Mac.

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

Record any unexpected branch, SHA or local changes before running or updating. During the supervised test period, do not pull, reset, change branches or install a new version without explicit agreement. Close the app normally when finished.

For a **new isolated development clone**: Node.js 20+ (see package.json), pinned Electron and dependencies. Install with `npm ci`, run `npm test`, then `npm start`. The launcher may download the matching Electron engine on first start. Do not copy private files into the clone.

## Where to go next

| Document | Purpose |
| --- | --- |
| [HANDOFF.md](HANDOFF.md) | Current state, operational reference, approval and pending validation |
| [ROADMAP.md](ROADMAP.md) | Priorities, milestones, gates and test schedule |
| [AGENTS.md](AGENTS.md) | Shared working rules for all development tools and assistants |
| [Setup and recovery](docs/USO.md) | Local profile, Gmail, memory backup, export and recovery (Portuguese) |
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

- Keep personal configuration and API credentials local. Setup and recovery: [docs/USO.md](docs/USO.md). Contracts: [MEMORY-BRIDGE.md](MEMORY-BRIDGE.md), [PERSONAL-NOTES.md](PERSONAL-NOTES.md), [CORTEX.md](CORTEX.md), [EXECUTIVE-REVIEW.md](EXECUTIVE-REVIEW.md).
- Never reset, replace or erase personal memory as part of updating the app. A rollback of source code is not a restore of personal data.
- Keep branch backups. Do not publish personal records or open security findings; report the latter in the private technical Cortex.
- The previous local v0.32 installation, if still on the Mac, is retained for rollback.

## Features and their limits

Present in the app; the version is the one that added each.

- Projects panel: local goals and milestone planning; illustrative tracking is never a measured readiness score.
- Clean front end + right rail (v0.15.0): configured weather, news, local schedule and agent roster; unavailable information is labelled.
- Second brain — Obsidian vault upgrade (v0.10.0): template notes, inbox capture, memory links and approved retrieval; no third-party code, skills or template text is installed or copied by that feature.
- Hands — computer control (v0.7.0): restricted local actions, explicit approval where required. Background and Drive are NOT AVAILABLE on Intel Macs and are not implemented on other architectures either.

## Development

Branch from the current main. Open a draft PR, test it, get an independent review of the exact SHA and the owner's approval before integration. No experimental work goes into the build under supervised test. Rules: [AGENTS.md](AGENTS.md).
