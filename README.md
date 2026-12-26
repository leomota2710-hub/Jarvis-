# JARVIS — personal desktop assistant

## v0.48.0 — Neural Constellation, humanoid mode and living scenes

JARVIS is a volumetric neural constellation that contracts with speech and thinking, with a unified visual theme. Runs, goals and agents have scenes of their own; the optional humanoid picture remains local. The previous v0.47.0 source is preserved at `backup/v0.47.0-before-neural-20261226`. The real Intel Mac acceptance test remains pending.

## v0.47.0 — Video line and real figures

One idea goes through reference, script, edit plan and publishing package. Each step is done by its own
agent, by itself, inside the monthly ceiling. The owner approves once, at the end; it stops earlier only for a
real problem. Figures counts missions, cost, time
and verdicts from saved records only. Nothing is published, sent or sold.

## v0.46.0 — Business context and Argos

The company card holds the business (offer, client, price, voice, tools, projects) in the local
database only. `company-template.json` is an empty model of the private file that can fill it in.
Argos analyses a reference video from a link, a file or a transcript.

## v0.43.0 — Cinematic, Lock In and natural voice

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
`~/Library/Application Support/jarvis/mnemosyne/memory-v1.sqlite`. In the desktop app,
new daily snapshots are verified and encrypted with Electron's OS-backed secure
storage, at most 14 encrypted copies. If encryption is unavailable, the snapshot
fails instead of creating a plaintext backup. Legacy plaintext copies are left
untouched; active SQLite, Obsidian, older copies and manual JSON exports are not
encrypted by this update. Secure storage binds encrypted copies to the Mac/account;
keep a separate private, appropriately protected off-device export. A crash during
snapshot creation may leave a temporary private plaintext SQLite file.

Memory → Prepare recovery copy decrypts a selected verified encrypted snapshot to
a **new** private SQLite file, never overwriting the running database. A live restore
is not implemented: quit JARVIS, preserve the current database, and obtain guidance
before replacing it (restoring older state also restores historic agent ledgers).
Do not select a public repository as the destination.

### Security & Diagnostics

- With a monthly ceiling set, agent missions and agent tasks from the chat that fit in it
  start without asking, and queued missions follow one another. Above the monthly or
  daily ceiling, or with no monthly ceiling, each one asks first. The queue never starts
  when the app opens or while the agents are paused. The daily ledger starts with
  v0.38.2; prior monthly totals are preserved. Provider billing is authoritative, and
  ceilings cover agent work, not chat, research or voice spend.
- Settings → System Diagnostics shows local measurements (sum of app-process CPU
  and RAM), GPU acceleration state, key presence (not an API health check), backup
  and queue status. Pause prevents new agent work; aborting a sent request cannot
  guarantee a refund. Resume does not start queued work by itself.
- With the card on, missions receive his projects and training (a switch on the Card
  turns this off); vault notes are not sent. Health and finance items are permitted
  only for an explicitly addressed matching specialist/team. Agents may search the
  web with the card on: each query passes a local filter that refuses card text and
  names. The filter lowers the risk of a private detail in a search; it cannot
  remove it, and names inside projects or training are only caught as part of a
  longer quote. The last delivery of the same agent or team, up to three days old, goes
  along with a new order, and the filter also refuses searches that quote it.
- Automatic briefing stays on by default (it can be turned off in the panel); its
  speech, like reminder/timer alerts and the end of Lock In, uses the chosen (paid) voice
  inside the monthly ceiling, and the free Mac voice without a ceiling or above it. Manually started live/classic voice is still
  paid where configured. Transcription is counted at its list price per minute.
- With a monthly ceiling on the Card, chat, research, council, summaries, agents and
  voice run without a question, also after the app is reopened, and all of them count
  toward the ceiling. JARVIS asks above it, without one, or for a brain whose price is
  unknown (Muse). Above the ceiling replies are spoken with the free Mac voice, and a
  live conversation ends when the ceiling is reached.
- A card remains for the screen, copied text, deleting a reminder, work handed to
  Muse, web addresses written by a model and orders that could not be read clearly.
  None of these estimates is a provider-enforced cap. Normal non-Claude chat
  still uses provider-default output limits; the estimate is not a worst case.
- No live API probe, performance benchmark, encrypted memory restore in place,
  Electron upgrade or universal chat/voice cost enforcement is claimed by this
  candidate.

### Features

- Daily briefing: opening line for the hour, important Gmail, reminders, calendar, Garmin
  and training, headlines, weather, projects, agents and a closing line, in one live report, spoken on "good morning" and on the first use of the day (can be turned off in
  the panel). Reading the sources uses no AI model; manual speaking uses the configured voice; automatic speaking is local.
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
