# JARVIS — personal desktop assistant

## v0.33.0 — Unified

Full source distribution for macOS. This release combines the Claude model
migration, encrypted credential storage, Agent Core, Observatory and War Room.
It no longer depends on chained installer patches. The previous working
installation is a rollback point until the new release is validated on-device.

### Installation

Requires Node.js 20+ and the pinned Electron dependency. From a clean clone of
the public code repository:

```sh
npm install
npm test
npm start
```

Updates use the main branch and a fast-forward-only pull. Do not copy credentials,
local settings, database files or an Obsidian vault into the source repository.

### Local-only preferences and memory

Create `~/.config/jarvis/profile.json` outside the code repository and keep it
private. Its optional fields are:

- `weather`: name, latitude, longitude and IANA timeZone.
- `scheduledJobs`: id, label, time (HH:MM) and days (null for daily, or weekday
  numbers 0–6). This is a display schedule, not an external task scheduler.
- `legacyGoals`: labels for local project planning.
- `memoryRemote`: exact HTTPS or SSH URL of an authorized, verified private
  GitHub repository named `jarvis-memory`.

Without this profile, weather, the configured timeline and repository sync are
unavailable. The local vault can still be read. The app validates both fetch and
push destinations against the authorized remote. See MEMORY-BRIDGE.md.
API keys are stored in encrypted machine-local credential storage, not this file.

### Features

- Claude Sonnet 5.6 / Opus 5.6 saved-model migration. Haiku remains the
  lower-cost fallback. Auto never silently upgrades to Opus. Token caps
  unchanged; truncated outputs are labelled and not automatically retried.
- War Room and Agent Core: real local job states, approved text work, human
  review, recorded handoffs, one worker at a time, model-specific estimated
  costs before authorizing a job. No claim that text workers operate external tools.
- Observatory: Garmin charts and activity history when configured, approximate
  day/night news globe with RSS thumbnails, interactive note graph. Unavailable
  data is explicitly marked.
- Projects panel: local goals and milestone planning, illustrative expedition
  and triathlon tracking, no fabricated progress or readiness scores.
- Voice and chat: configurable language and persona, realtime and classic voice,
  adaptive graphics with Eco/Balanced/Cinematic profiles.
- Clean front end + right rail (v0.15.0): configured weather, news,
  local schedule and agent roster; honest offline states.
- Second brain — Obsidian vault upgrade (v0.10.0): template notes, inbox capture,
  memory links and approved retrieval; no third-party code, skills or template text is
  installed or copied.
- Hands — computer control (v0.7.0): restricted local actions, explicit approval
  where required. Background and Drive are NOT AVAILABLE on Intel Macs and are
  not implemented on other architectures either.

### Limits

This is a prototype. Existing API costs are estimates from usage and list prices.
Normal chat does not yet show a universal pre-send cost estimate. Live provider,
Garmin, macOS voice, performance and local credential/vault availability must
be tested on the target Mac. Do not treat mock tests as live service acceptance.

Older versions remain in Git history for recovery. The current supported source
is main; the previous local v0.32 installation should be retained for rollback.
