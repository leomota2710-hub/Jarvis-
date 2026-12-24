# JARVIS — personal desktop assistant

## v0.40.0 — A new look

Full source distribution for macOS. This release combines the Claude model
migration, encrypted credential storage, Agent Core, Observatory, the company of agents and a new visual identity.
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

- `userName`: how JARVIS calls you when the formal persona is off. Without it, the
  first name of the macOS account is used.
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

Projects and training can be typed in Projects, or added once from an optional
`~/.config/jarvis/about.json`, also private: `{"projects": [{"title": "...", "next":
"...", "due": "YYYY-MM-DD"}], "training": ["..."], "notes": ["..."]}`. The file only
adds what is missing; it never changes or removes anything, and the same file is
read only once. These facts go with questions to the AI provider you chose.

### Gmail in the briefing

Off until connected in Settings with a Google app password. `mail-reader.js` opens
the inbox read-only and fetches sender, subject and date of unread messages that
Gmail marked as important. Message bodies are never requested. The app password is
stored encrypted and is not given to the window. A spoken briefing sends those
senders and subjects to the voice provider.

### Local memory: backup, export and restore

Approved memories, goals, reflections, reminders and agent tasks live in one SQLite file:
`~/Library/Application Support/jarvis/mnemosyne/memory-v1.sqlite`. JARVIS copies
it once a day into the `backups` folder beside it, checks each copy and keeps the
14 newest. These copies protect against a damaged file or a bad update, not
against losing the Mac: use Memory → Export memory and keep that file somewhere
private. Copies and exports are not encrypted, and a deleted item stays in older
copies until they rotate out.

To restore a copy, quit JARVIS, rename `memory-v1.sqlite` to keep it, then copy
the chosen `backups/memory-YYYY-MM-DD.sqlite` to `memory-v1.sqlite`. There is no
restore button yet.

### Features

- Daily briefing: opening line for the hour, important Gmail, reminders, calendar, Garmin
  and training, headlines, weather, projects, agents and a closing line, in one live report, spoken on "good morning" and on the first use of the day (can be turned off in
  the panel). Reading the sources uses no AI model; speaking uses the configured voice.
- Reminders: "remind me every weekday at 8:00 to stretch". They ring with a macOS
  notification while JARVIS is open, even with its window closed; anything due while it
  was quit appears at the next start. Calendar → Test alert checks the permission.
- Claude Sonnet 5.6 / Opus 5.6 saved-model migration. Haiku 5.5 is the
  lower-cost fallback. Auto never silently upgrades to Opus. The output cap leaves
  room for the model's reasoning; truncated outputs are labelled and not automatically retried.
- War Room and Agent Core: real local job states, approved text work, human
  review, recorded handoffs, one worker at a time, model-specific estimated
  costs before authorizing a job. No claim that text workers operate external tools.
- Observatory: Garmin charts and activity history when configured, approximate
  day/night news globe with RSS thumbnails, interactive note graph. Unavailable
  data is explicitly marked.
- Projects panel: local goals and milestone planning, illustrative expedition
  and triathlon tracking, no fabricated progress or readiness scores.
- Classic voice reads replies through the OpenAI Realtime API
  (`gpt-realtime-2.1-mini`), and falls back to the macOS voice if the model fails
  or does not read the text as written.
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
