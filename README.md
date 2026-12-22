# Jarvis — Mac app prototype

Leo's Jarvis desktop command centre: Event Horizon artwork from Leo's
approved reference, real home/chat/navigation panels, voice, Obsidian vault
context and a **brain router** for Muse (Meta), Claude and ChatGPT.

## v0.27.0 — Event Horizon / core stability

- Home uses a local 56 KB WebP, not an always-running particle animation.
  Chat has a compact avatar. Mini and Showcase retain the live canvas.
- Settings → Graphics performance: Auto, Eco, Balanced, Cinematic. Eco
  stops decorative motion; Auto adapts the live canvas when that view is used.
- API keys migrate from legacy browser storage to Electron safeStorage when
  supported by the OS. Failed migration does not erase the old keys. Existing
  older versions may ask for keys again after successful migration.
- Memory sync refuses other repositories; configure only the expected private
  jarvis-memory remote. Reading notes and journaling remain configurable.
- Agents → Independent review requires two connected providers and explicit
  approval. It sends only the entered text, not vault notes, and incurs API
  usage charges. Local daily priority makes no extra AI calls.
- Run `npm test` before `npm start`. Actual Mac graphics, microphone,
  Keychain and live provider integrations require a local test.

## Install on your Mac (5 minutes)

1. Install Node.js LTS from https://nodejs.org (click the LTS macOS installer,
   open it, Continue through it).
2. Get the code — clone from GitHub, or unzip `jarvis-app.zip` into Downloads.
3. In Terminal, paste each line separately and press Enter after each:

```sh
cd ~/Downloads/jarvis-app
```

```sh
npm install
```

```sh
npm start
```

Notes that save tears:

- `npm install` downloads Electron (~100 MB) the first time; wait for it to finish.
- Newer npm blocks install scripts for safety. This repo pre-approves only
  Electron's script (`allowScripts` in `package.json`), so a fresh install
  works first try. If you ever see "Electron failed to install correctly",
  `npm start` repairs it automatically by downloading Electron directly.
- Versions are pinned (Electron 39.8.10) so installs are reproducible.

Jarvis opens. Without any API key it runs in **demo mode** so you can test the UI.

## Jarvis → Muse bridge (v0.26.0)

Leo: "Constrói a ponte Jarvis → você" — Jarvis should be able to use
Muse's functions. No API key does that: Muse's power is the accounts
Leo approved inside Muse (Gmail, Calendar, browser, wallet), not a
model key. The bridge is the shared vault queue instead.

Say/type `ask Muse to check my email`, `pede ao Muse para reservar o
voo do meu irmão`, `manda para o Muse: prepara o vídeo para publicar`
or `Muse, book the flight`. Confirm card first, then the app queues
`- [handoff] Muse: <task>` in vault `Memory/tasks.md` and
**auto-syncs** the private `jarvis-memory` repo — Leo no longer has to
click Sync memory for a handoff to leave the Mac. Heavy and needs-OK
agent dispatch (Editor render, Publisher, Inbox) auto-syncs the same
way. Syncs are chained, never concurrent, so a task queued mid-sync
still gets its own commit and push.

Honest latency and gates: Muse checks the queue **about every
15 minutes** — not instant. He executes with his connected accounts;
spending, sending and publishing still need Leo's explicit approval
(exact total first) **in Muse chat**. Results are written back to
`Memory/tasks.md` as `[done]`/`[needs-ok]` lines with notes (full
output in `Memory/work/<agent>-<date>-result.md`), shown in the
Agents screen **Muse bridge** section after the next sync, and
announced once in Jarvis chat (persisted dedupe; first run seeds
silently so old results do not spam).

Offline/unconfigured honesty: if sync is not configured or fails
(no network, git sign-in, conflict), Jarvis says the task is queued
in the vault and has **not** reached Muse yet, and tells Leo to click
Sync memory — "sent to Muse" is only ever said after a sync actually
succeeded. The queued line stays in the local vault file (committed
locally when git is set up) and goes out with the next successful
sync. Auto-sync commits all vault changes, but refuses to stage
secret-shaped files (`.env*`, `*.key`, `*.pem`, credentials/secret
names) even if the clone has no `.gitignore`.

## More context in memory (v0.25.0)

Leo emphasised richer memory context on every message: retrieval now injects ~22k chars (~5.5k tokens, badge shows the estimate — this costs a little more per message on his API credits) with profile, briefing, decisions, agents, tasks queue, training, projects and channel always in, latest journal + conversation summary, up to 8 keyword-matched notes, 32-turn live history, plus an extractive summary of older turns. Agent questions get the full roster/task excerpt.

## Agent dispatch + news (v0.25.0)

Leo: "Jarvis must actually control agents — send video, Editor edits." Say/type `assign to Editor: edit my video`, `Scriptwriter, write a hook about raises`, `manda para o Editor: edita este vídeo`. Confirm card first, then: task queued in vault `Memory/tasks.md`, agent shows WORKING live in Agents screen + rail, the brain produces the work product (script, caption, research brief, design brief, edit plan) saved to `Memory/work/<agent>-<date>.md`, completion reported in chat. Editor video jobs open a file picker (path stays in main process) and probe ffmpeg/ffprobe honestly. Heavy execution — render, publish, send, book, buy, build code — is queued as a Muse handoff in `Memory/tasks.md`, never faked as done. Publisher/Inbox stay needs-OK.

News rail is now mainly **BBC, CNN and Fox News** (BBC World/Business/Technology, CNN via Google News because CNN's own RSS froze in 2024, Fox News latest/world); G1 Brasil and NYT are secondary, labelled, and only fill leftover slots.

## Answer like Jarvis (v0.24.2, in v0.25.0)

Leo, live photo 2026-12-22: the research answer was a robotic citation dump. Now Jarvis answers the way Muse Jarvis answers him — natural, concise, personal, Sir, opinion first, connected to his goals from memory (Mont Blanc, September 2027), no "I can answer using these sources", no inline `[1]` markers, irrelevant results silently ignored, sources as one small line at the end. Same voice for page/clipboard summaries and screen descriptions; long answers carry no "Understood — done" header. Memory retrieval gained EN/PT domain synonyms (PC→gaming/projects, videos→channel, Mont Blanc→training), `Updated:`-date recency ranking, training/projects/channel notes always in context, and named-agent task excerpting; the private vault was re-seeded richer and current (2026-12-22).

## Eyes + research + power (v0.24.0)

- **Gated eyes:** "what's on my screen?" / "o que está no meu ecrã?"
  shows a confirm card naming the vision brain/model first. One
  screenshot of the primary display is described by Claude/ChatGPT
  vision (cost shown with the result), never saved to disk, and the
  description is shown once — not persisted to history or the vault
  journal. macOS Screen Recording permission is reported honestly
  with the exact Settings path. No vision key = nothing is captured.
- **Cited research:** "research …" / "investiga …" fetches real web
  sources in the main process (DuckDuckGo, Bing fallback; public
  https on port 443 only, re-validated on every redirect, size/time
  capped) and answers with [n] citations + a source list. Scout
  shows as working in the rail only while it really runs.
- **Read/summarise (confirm first):** "summarise this page <link>"
  and "summarise my clipboard" — secrets redacted before the brain
  sees the text, result shown once, not persisted.
- **Files:** "find my payslip file" searches Spotlight in the safe
  home folders (Documents/Downloads/Desktop/Pictures/Movies/Music,
  document/image/media types only); "open file 1" opens it with the
  same containment + symlink checks in main.
- **Remember/remind (confirm first):** "remember to call William
  tomorrow" appends one checkbox task to vault `Memory/briefing.md`
  (append-only, symlink-refused, secrets redacted).
- **Media + lock (confirm first):** "pause music" / "next song" /
  "previous song" / "stop music" control the one app actually
  playing (Spotify or Music, fixed osascript allowlist); "lock
  screen" locks the Mac. Brightness stays honest: F1/F2.
- **Clickable rail:** Galway opens the full Open-Meteo weather panel
  (current feels/humidity/wind/pressure, sunrise/sunset, 48h
  temperature/rain/wind charts, next 12 hours, 7-day forecast);
  Today opens Briefing, News the full headline list, Agents the
  Agents screen.

## Safe hands, on-screen timers + Training agent (v0.22.0)

Leo asked for real computer control, a Training agent inside Jarvis,
and a timer that appears on screen when set. All three are local and
deterministic — **the brain never produces commands**; only Leo's own
anchored phrasing (typed or spoken, EN/PT) is parsed by
`renderer/intents.js`, and the main process re-validates every
argument before acting (`execFile` argv only, never a shell).

**Runs at once (open/search/read tier):**

- "open Spotify" / "abre as Notas" — allowlisted common apps only,
  never Terminal or security tools.
- "open youtube.com" — public https only; no credentials in the URL,
  no localhost/private addresses, other schemes refused by name.
- "open downloads" / "open the training note" / "abre a nota de
  treino" — known home folders and vault notes, containment-checked
  in main including symlink escape; executables/scripts never open.
- "search for …" / "pesquisa por …" — web search.
- "play … on Spotify" / "toca música de …" — opens Spotify search
  (press play there; Jarvis does not control playback).
- "set a timer for 10 minutes for the pasta" / "põe um timer de 10
  minutos para a massa" — **on-screen countdown ring** appears only
  while a timer is set: label, pause/resume/cancel, multiple timers,
  alarm sound + spoken "Timer done" + notification, then it
  disappears. In-memory only; quitting Jarvis clears timers.

**Confirm card first (write/system tier)** — exact action shown,
click Confirm or say/type "confirm"/"cancel" ("confirma"/"cancela"):

- "note: …" / "anota …" — appends to vault `Inbox/YYYY-MM-DD.md`
  (secrets redacted, vault-writing toggle respected).
- "set volume to 40" / "volume para 40" / "mute" / "volume up" —
  fixed osascript template from a validated 0–100 integer.
- "cancel my timers".

**Refused honestly, never faked:** shell/Terminal, deleting files
(only the Mac-health Trash flow, exact path confirmed), sending
email/messages (via Muse in chat), continuous screen watching
(one confirmed screenshot only, v0.24 above),
screen brightness (no safe standard API on this Intel Mac — F1/F2),
clicking/typing in other apps, Background/Drive screen-agent modes.

**Training agent** (Saúde panel, "Training agent" chip, or say
"should I train today?" / "devo treinar hoje?"): deterministic
train / rest / modify verdict at the top of the Health panel, from
live Garmin recovery (Body Battery, sleep, HRV vs Leo's own week
median, resting HR) plus the coach plan in vault
`Memory/training.md` (fallback: briefing health lines). **The
Infinity coach is the authority — the agent never cancels a coach
session.** Red recovery against a hard coach session = conflict
flagged, suggestion is modify + message the coach. Pain/illness in
the notes routes to coach/professional, no diagnosis. The app has
**no Gmail/Treinus access**: Muse seeds the coach plan into the
vault from Treinus/Gmail and Leo syncs memory — the panel says so.
"Explain with the brain" is an explicit button; nothing is sent to
a brain without that click.

## Actually smart + ancient black hole (v0.18.0)

- **Rich context every message:** profile + briefing + agents +
  ChatGPT-notes index + keyword-matched note excerpts (accent-insensitive
  EN/PT retrieval, excerpts around matches, ~14k-char cap). Header badge
  shows `context: N notes · ~tokens` honestly.
- **Leo's standing rules + today's date** injected into every brain call.
- **Cheap-first Auto routing:** trivial/quick/personal -> cheapest brain
  (ChatGPT Luna, else Claude Haiku); reasoning/writing/code -> Claude
  Sonnet; review -> ChatGPT. No silent Opus in Auto. Manual mode wins.
- **Cost meter:** per-reply brain/model + estimated cost (token counts x
  list prices, labelled estimate), persisted per-brain totals in header
  and Settings with reset. Provider balance is the truth.
- **Conversation memory:** history persists across restarts; older turns
  are summarised locally (redacted) into `Memory/conversations/`.
- **Local tools, no API cost:** "what do you remember about X",
  "sync memory", "today's briefing", "open projects" (and PT forms),
  "how much have we spent?".
- **Ancient black hole:** bronze astrolabe tick ring counter-rotating,
  sparse bronze embers, slower heavier swirl; clean shot, 20fps idle cap.

## Connect the brains

Open **Settings** in the app and paste keys for any brains you have
(one is enough; all three unlocks full Auto routing):

| Brain | Get a key | Notes |
|---|---|---|
| Muse (Meta Model API) | https://dev.meta.ai → API keys | Models `muse-spark-1.3` (fast/cheap), `muse-wonder-1.0` (strongest). Pay-per-use, billing required. |
| Claude (Anthropic) | https://console.anthropic.com → API keys | Separate from Claude Pro subscription; pay-per-use. |
| ChatGPT (OpenAI) | https://platform.openai.com → API keys | Separate from ChatGPT Plus; pay-per-use. |

Wrong-field keys are auto-detected on save (`sk-ant-…` = Claude, other
`sk-…` = ChatGPT) and moved with a note; routing only ever picks a brain
that actually has a key. Keys are stored **only on your Mac** (app local storage). They are never in
the code, never in this folder, and must never be committed to GitHub.
Each chat call goes directly from your Mac to that provider.

## Brain router — Jarvis chooses

**Auto mode (default)** picks the best brain for the task:

| Task type | Brain | Examples |
|---|---|---|
| Code / writing | **Claude** | "write code…", "escreve o roteiro…", debug, app, repo |
| Review / second opinion | **ChatGPT** | "review this…", "find the bug", audit, critique |
| Personal / life context | **Muse** | training, snus, flights, briefing, shifts, channel ideas, money |
| Everything else | **Muse** | default Jarvis brain |

Rules and fallbacks:

- The **Brain bar** in the Menu drawer forces a brain: Auto / Muse / Claude / ChatGPT.
- Every Jarvis reply is labelled with the brain that answered and why,
  e.g. `Jarvis · Claude — code / writing`.
- If the chosen brain has no key, Jarvis falls back to the next available
  brain and says so in the label. With no keys at all: demo mode.
- Routing rules live in `renderer/brain.js` (`ROUTES`) — easy to tweak.

## Shared memory — all brains, one memory

Leo's rule: **Muse, Claude and ChatGPT share the SAME memory.** No brain
keeps private memory. The memory is plain markdown in your Obsidian vault:

```
JarvisVault/
  Memory/
    profile.md      ← who Leo is (small, stable, always read)
    decisions.md    ← dated decisions every brain must respect (always read)
    journal/
      2026-12-20.md ← one file per day, appended by the app
  Channel/  Training/  Money/  Jarvis/
  Inbox/            ← capture: loose thoughts land here first
  Wiki/             ← linked one-idea notes + index (AI proposes, you approve)
  Templates/        ← daily / zettel / source / decision / project shapes
```

How it works:

1. Copy `vault-template/` to e.g. `~/Documents/JarvisVault`, open it in
   Obsidian, and in Jarvis Settings **Choose…** that folder.
2. **Read:** every brain call — whichever brain Auto/manual routing picks —
   includes `Memory/profile.md` + `Memory/decisions.md` plus the most
   relevant journal/other notes for your question, as context.
3. **Write:** after each conversation the app appends a dated entry to
   `Memory/journal/YYYY-MM-DD.md`: time, which brain answered, your message,
   Jarvis's reply summary, and extracted facts (sentences like "remember…",
   "I decided…", "prefiro…" — extracted locally, no extra API cost).
4. Next time, a different brain reads that same journal. Tell Claude a fact
   in the morning; Muse knows it in the evening. That is the shared memory.
5. You own it: edit or delete any note in Obsidian; toggles in Settings can
   pause memory reading or journal writing. Keep the vault private — it is
   your life, never commit it to a public repo.

**Memory bridge (Muse in chat ⇄ this app):** sync the vault through a
**private** GitHub repo named `jarvis-memory` — never this public repo.
3 steps: (1) create private `jarvis-memory` on GitHub, (2) clone it and
choose that folder as the vault in Settings, (3) select `jarvis-memory`
for the Muse GitHub App and tell Jarvis in chat. Then **Settings →
Sync memory now** pulls/pushes with your normal git login (no tokens
stored). Full design + Muse-side rules: [MEMORY-BRIDGE.md](MEMORY-BRIDGE.md).

## Voice

Tap **Talk** once and just talk. With a ChatGPT (OpenAI) key saved this
opens the real-time voice session described under v0.3.0 below. Classic
Talk (the fallback, or when real-time voice is toggled off in Settings)
listens, ends your turn when you pause (~2s silence, or tap **Stop &
send**), transcribes with your ChatGPT key (`gpt-transcribe`), sends it
to the brain, shows the reply as a caption, speaks it aloud (OpenAI TTS,
masculine `cedar` voice with British-accent instructions; system voice
fallback), then listens again — hands-free until you tap **Stop
conversation**. English and Portuguese both work, and voice costs run on
your OpenAI credits. Note: OpenAI shuts its Speech API models down
6 Jan 2027 (replacement: Realtime API); classic Talk then relies on the
system voice for replies.

First Talk click shows the one-time macOS microphone prompt — click
**Allow**. If it was ever denied: System Settings → Privacy & Security →
Microphone → turn on **Electron** (dev runs via `npm start`; packaged
builds show **Jarvis**), then quit (Cmd+Q) and restart. Jarvis opens that
Settings page for you and shows the steps in chat. Web Speech recognition
cannot work in Electron, which is why Talk records + transcribes instead.

### Local voice — optional VoiceStudio provider (v0.7.0)

Classic spoken replies can use your own local, open-source voice server
instead of OpenAI TTS — e.g. **VoiceStudio** (debpalash/VoiceStudio,
formerly OmniVoice-Studio), a local ElevenLabs alternative with an
OpenAI-compatible API. **Settings → Local voice (optional)**: enable
toggle (**off by default**), base URL (default
`http://127.0.0.1:3900/v1`), and a voice name (as named in your local
server; blank = its default). When enabled, classic TTS tries the
local provider first; if it fails, Jarvis falls back to the OpenAI
voice (or the system voice with no key) and **says so in chat** — never
a silent fake. Real-time voice is unchanged. The request runs in the
Electron main process, the URL is validated there too, and your OpenAI
key is **never** sent to the local server (no auth header). Only
localhost / private-network addresses are accepted (`127.x`,
`localhost`, `10.x`, `172.16–31.x`, `192.168.x`, link-local, private
IPv6) — a public URL is refused in Settings, so reply text cannot be
sent to a random internet host by a typo or a hand-edited settings
file. `system check` gains a **Local voice (optional)** row: off shows
as info (not a failure, does not break "all clear", and Jarvis does
not ping it); enabled shows whether the server actually answered.

Honest limits, read before enabling:

- **Intel Macs cannot run VoiceStudio's local Python backend** — and
  Leo's MacBook is Intel. It needs Apple Silicon, Windows or Linux.
  The feasible setup for Leo is a **remote backend on the private
  network** (e.g. the future gaming PC running VoiceStudio, Jarvis
  pointed at `http://192.168.x.x:3900/v1`). Jarvis only talks to the
  server; it does not install or run it.
- **Licence / monetisation warning:** the VoiceStudio app is AGPL and
  its default engine weights are **CC-BY-NC (non-commercial)**. Do not
  use a voice generated with those weights in monetised channel videos
  without checking the licence first or switching to an engine whose
  licence allows commercial use.
- **No voice cloning without consent:** only clone/design voices you
  have the right to use — never another person's voice without their
  clear permission.

## Rituals — say it or type it (EN + PT)

The reel-inspired commands work identically spoken via **Talk** or typed,
and also from the **Briefing / Agents / Office / Watchtower / Hands / Second brain / System check** chips:

| Say / type | What happens |
|---|---|
| `Bom dia, Jarvis` / `Good morning Jarvis` | Spoken morning briefing beside the humanoid: greeting, date, honest improvements count from `renderer/changelog.js` ("N since yesterday" only when entries are really that new), then agenda / health / inbox / pending commitments / weather / news **only from `Memory/briefing.md` in your vault**. No file yet = Jarvis says inbox/commitments are not connected to this app (real triage lives in Muse chat) and never invents numbers; the brain adds a short note from shared memory only. |
| `system check` / `verificação do sistema` | Checklist panel: microphone permission, brain key present (never the value), TTS + transcription readiness, local-voice reachability (info only when the optional provider is off), memory vault path/notes, sync remote (repo name only), read-only Mac health (macOS/chip/RAM/disk free, no username), internet, app version. Spoken summary; "all clear" only if **every** real check passes. |
| `split up` / `dividam-se` (or Agents chip) | Agent nodes — Scout, Builder, Senior Dev, Editor, Publisher, Inbox, Training — with status (ready / working / needs your OK), last report from `Memory/agents.md` if present, and a 24h timeline of scheduled Jarvis jobs (07:35 Space refresh, 08:00 briefing, Mon 11:04 PC watch, 21:02 snus check-in, 23:00 Garmin, 01:30 snus nudge, Sat 19:27 podcast) with the next one highlighted. Honest label: agents run via Muse chat/scheduled jobs; the app shows the roster, not invented live status. |
| `Jarvis, research X` / `investiga X` | Cited research (v0.24): real sources fetched in the main process (DuckDuckGo/Bing, public-https validated on every redirect), natural personal answer, sources small at the end, Scout shown working in the rail while it runs. No sources returned = Jarvis says so, never invents them. |

Personality: silence mid voice-session gets one dry line before Jarvis goes
quiet; working after 01:00 gets one gentle comment per session. Settings has
a **formal butler persona** toggle (senhor/sir) that applies to rituals,
brain replies and real-time voice; turning it off means Jarvis addresses
Leo by name. Settings also has **personality trait sliders** (see v0.4.0
below) that tune Jarvis's character everywhere at once, plus a
**reply-language selector** (Auto / en-GB / pt-BR, v0.4.1 below).

## Council — test an idea before spending (v0.8.0)

`council: <idea>` / `convene the council on <idea>` /
`test this idea: <idea>` — PT: `conselho: <ideia>` /
`reúne o conselho sobre <ideia>` / `testa esta ideia: <ideia>` —
typed, classic Talk, or real-time voice (panel renders, Jarvis
acknowledges). Instead of one warm "what do you think?" answer, ONE
structured brain request argues the idea from three named
perspectives adapted to its sector — **pricing strategist**,
**skeptical client**, **sector specialist** — each with its own
verdict, then an explicit **Where they disagree** section (the
disagreements surface the risks), then a **Synthesis**:
keep / change / next concrete step. The full debate renders as HUD
blocks + chat; the spoken summary is the synthesis and next step
only. No idea given = Jarvis asks for it, never invents one; demo
mode (no key) refuses honestly instead of staging fake experts.
Honest caveat, in every reply: this simulates expert thinking, it
does not replace real experts or market research — no invented
market numbers (assumptions are labelled), verify serious decisions
for real. In showcase mode the Council is **counts-only** (idea,
verdicts and next step stay off camera — including your own command
line and Jarvis's acknowledgement caption).

## Agent Office + team missions

`agent office` / `office map` / `mission board` / `show me the team`
— PT: `escritório dos agentes` / `mapa do escritório` /
`quadro de missões` / `mostra a equipe` — or the **Office** chip
opens the virtual office beside the humanoid: the full 12-agent
roster in five rooms (Research, Build, Review, Studio, Operations),
a Kanban board (Working / Ready / Waiting for your OK), and brain
routing (Muse = coordination/memory, Claude = writing/review,
ChatGPT = research/voice; "connected" means a key is present in
Settings — not a live connection test — names only, and a mission
step falls back to any brain that has a key). Status comes **only** from `Memory/agents.md` — with no
report, nobody is shown working. `team mission: <goal>` /
`missão da equipe: <objetivo>` splits one goal into
research → build → (design, for visual goals) → Senior Dev review →
your approval, each step assigned to the brain best at it. A mission
is a **plan, not execution**: nothing runs from the panel; approve it
and the team works via Muse chat. A mission needs explicit syntax
(`team mission: <goal>`, or the bare command and Jarvis asks) —
"team mission accomplished" stays ordinary chat. In showcase mode
vault reports and mission goal details stay off camera, including
your own command-line caption and Jarvis's acknowledgement caption.

## Light mountain-god design (v0.12.0)

ChatGPT's design Leo approved, rebuilt light so the Intel Mac does not
freeze: a static 59KB WebP backdrop (`renderer/assets/mountain-god.webp`,
cropped from the design photo), dark-green/orange glass cards (Galway
clock, Recuperação, Hoje, Agentes — honest dashes where no data is
connected), Portuguese menu (Início/Agentes/Memória/Saúde/Projetos).
Canvas is capped at 24fps, 220 particles, DPR 1, pauses when hidden,
static under reduced-motion; expensive backdrop blur is off. The bottom
typing area is always visible, including after "Rise, Jarvis".

## Mountain-temple scene (v0.11.0)

Leo's reference reel (DgOZWC8hN2a): a glowing particle head-and-torso
rising over a dark-green mountain valley with a classical temple
behind the figure, mist bands and a low moon — all drawn in canvas
(`renderer/particles.js`), no image assets, not too colourful.
Emerald is the default avatar colour (a saved old Arc-blue default
migrates once; re-pick Arc in Settings any time). "Rise, Jarvis"
answers "Rising now, Sir…", "where do you live?" gives the fictional
green-stone temple lore, good night dims the temple lamps, and
"walk me through all of my agents" introduces each agent by name and
role with honest counts. Showcase keeps the typing box + Talk visible
after Rise, and Settings is pinned outside the scrolling chip row.

## Fetch binding hotfix (v0.10.1)

Live on v0.9, real-time voice died with Chromium's
`Failed to execute 'fetch' on 'Window': Illegal invocation`:
`realtime.js` stored `this._fetch = o.fetchImpl || global.fetch`
and called `this._fetch(...)`, so `window.fetch` ran with the
client — not Window — as its receiver. The same
extract-then-call-unbound pattern was in `brain.js`, `voice.js`
(transcribe + speech) and `localvoice.js` (synthesis + probe).
All four modules now bind fetch — injected or global — to the
global object (`bindFetch(...)`) before calling it.
`test/fetchbinding.test.js` regression-tests every path with a
strict fetch that throws unless its receiver is the global
object, including the no-`fetchImpl` default-global path Leo
actually hit; it fails on the pre-fix code with the same
Illegal invocation error.

## Second brain — Obsidian vault upgrade (v0.10.0)

Inspired by the Obsidian second-brain repos reel (vault templates,
agent skills for notes, AI-maintained linked wiki notes,
Zettelkasten templates, plugin/theme lists) — built as an honest
original: **no third-party code, skills or template text is
installed or copied**. `vault-template/` gains:

- **`Templates/`** — daily note, zettel/atomic note, source note
  (book/article/video), decision and project, each with YAML
  frontmatter (`type`, `created`, `tags`, `status`) and
  `[[wikilinks]]`. Point Obsidian's Templates folder here.
- **`Inbox/`** — the capture folder. Say/type
  **`capture: <thought>`** (PT: `captura: <pensamento>`,
  `anota isto: <pensamento>`) and Jarvis appends the exact thought,
  timestamped, to `Inbox/YYYY-MM-DD.md` (your local date) in your
  private vault — only on that explicit command, only while vault
  writing is on in Settings, secrets redacted first, thoughts over
  2,000 characters trimmed and labelled as trimmed. No vault
  connected (or the vault folder is gone) = Jarvis says so and
  saves nothing; it never fakes a capture and never recreates a
  missing vault folder. Process the
  inbox weekly: delete, promote to a zettel/source/decision/project
  note, link it in the wiki.
- **`Wiki/`** — `index.md` (the map) plus the rules: linked
  one-idea notes distilled from your reading, summarised in your
  own words with sources cited. The AI **proposes**; you approve.
  Nothing is created, rewritten, merged or deleted in the wiki
  without your OK on the exact change.

`second brain` / `show me my second brain` — PT: `segundo cérebro`
/ `mostra o meu segundo cérebro` — or the **Second brain** chip
opens the HUD beside the humanoid, typed, classic Talk or real-time
voice: vault connected or honestly not (no path / folder missing /
nothing readable / real-but-empty vault are different answers),
counts **only from
real vault files the app just read** (notes, inbox capture days,
templates present x/5, wiki notes, `[[wikilinks]]` — the bridge
reads the first 200 notes and the cap is labelled), the template
list with present/missing state, and capture guidance. Note titles
and text never render in the HUD. In showcase mode it is
**counts-only**, and a capture thought (plus Jarvis's
acknowledgement caption) stays off camera. The vault stays private
— never in a public repo; if you sync it, use the private
`jarvis-memory` bridge above.

## Watchtower — operation view (v0.6.0)

`Jarvis, what have you noticed?` / `o que você percebeu?` (also
`operation view`, `watchtower`, `show me the watchtower`,
`torre de vigia`, `vista da operação`, `mostra-me a torre de vigia`,
or the **Watchtower** chip) opens the whole operation in one HUD beside
the humanoid — typed, classic Talk, or real-time voice (panel renders,
Jarvis answers in character):

| Section | Source (vault only) |
|---|---|
| Calendar | `Memory/briefing.md` → Agenda |
| Tasks | `Memory/briefing.md` → Commitments/Pendências |
| Inbox | `Memory/briefing.md` → Inbox |
| Memory | `Memory/agents.md` agent roster + last reports |
| Conflicts | Possible overlaps parsed from dated/timed lines in Agenda/Commitments/Health (e.g. `2026-12-22 14:00-22:20 Shift`, `tomorrow 09:00 dentist`, `das 14h às 22h turno`; a single time assumes 60 minutes, no date assumes today — assumptions are labelled) |
| Next steps — approval | Cards carried for Leo: conflicts first, then pending commitments, then agents with an explicit `[needs-ok]` status in `Memory/agents.md` (max 5; roster defaults alone never invent a waiting card) |

Honesty rules: the app has no Gmail/calendar access of its own — data
comes **only** from those two vault notes, and a missing source shows
an explicit "not connected" line instead of invented numbers.
**Approval cards are local only:** Approve/Dismiss records the decision
on this Mac (card id → decision; no personal text stored; only the
latest 200 decisions are kept) and performs no external action —
nothing is sent, booked, bought, published or deleted. In showcase mode the Watchtower is **counts-only** (numbers
per section, card details and buttons hidden), so it is safe to run on
camera; it is step 5 of the demo script below.

## Hands — computer control (v0.7.0)

`hands mode` / `computer control` / `what can you control?`
(`modo mãos` / `controlo do computador` / `controle do computador` /
`o que consegues controlar?` / `o que você consegue controlar?`, or
the **Hands** chip) opens an honest HUD beside the humanoid — typed,
classic Talk, or real-time voice (panel renders, Jarvis answers in
character) — modelled on Freefall-style voice + screen computer-use
agents, but truthful for Jarvis today:

| Mode | Status |
|---|---|
| Guide | **Available** — explains the steps, points at the right button/command; Leo clicks. Jarvis cannot see the screen. |
| Dry-run | **Available** — lays out the exact plan (targets, order, confirmation points) and acts on nothing. |
| Background | **NOT AVAILABLE on this Intel Mac** — working in another window is not built, and Freefall needs macOS 14+ on Apple silicon, so it cannot run here. It is not installed. |
| Drive | **NOT AVAILABLE** — taking mouse/keyboard to click and type is not built. No clicking, no typing in other apps, **no screen streaming** to any model. |

Safety gates shown in the HUD: confirm before anything is sent,
deleted, paid for or any credential is used; Esc/stop (Esc closes the
panel, and exits showcase); deletes to the Trash only; exact-target
confirmation before destructive actions; no screen streaming. The
only real Mac actions remain the pre-existing gated hands below
(read-only scans, listed app/cache → Trash after exact confirmation,
open a web search) — the Hands panel lists them, it runs nothing.
In showcase mode the panel is **counts/labels only** (mode labels +
availability, gate/action counts), safe on camera.

## Floating mini mode, avatar colours, connections (v0.9.0)

Kobi-inspired, kept honest. **Mini chip**, `mini mode` / `go floating`
/ `float on top` — PT: `modo mini` / `modo flutuante` / `fica
flutuante` — typed, classic Talk, or real-time voice, shrinks Jarvis
to a compact (280×360) **always-on-top** orb/humanoid (floats over
other apps on every Space) docked
bottom-right; drag it anywhere (buttons stay clickable), Talk still
works, and chat/settings/cards are hidden so nothing private can
show. `full mode` / `expand` — PT: `modo completo` / `volta ao
normal` — the **⤢ Full** button, or **Esc** restores the exact
full-size window (maximized/full-screen state included) and drops
always-on-top. Entering mini leaves showcase first, and entering
showcase expands mini first (different scenes, unambiguous privacy). In a plain
browser the compact layout applies but always-on-top floating needs
the Electron app — Jarvis says so instead of pretending.

**Settings → Avatar colour**: presets (Arc blue, Gold, Emerald,
Violet, Crimson, Ice) or a custom colour, persisted on the Mac
(`settings.avatar`, validated hex only) and applied to the
orb/humanoid particles, rings and buttons — including in mini mode.
The error state stays red whatever you pick.

**Connections chip**, `connections` / `what's connected?` — PT:
`conexões` / `o que está conectado?` — opens an honest panel:
Muse/Claude/ChatGPT keys, Obsidian vault, local voice and Mac hands
show **configured / not configured** from booleans only (key values
never enter the panel; "configured" = present in Settings, not a
live test), while WhatsApp, Gmail, Google Calendar, Notion, Zapier
and Spotify are labelled **via Muse chat — not connected inside
this app**. In showcase the panel is counts-only. **Screen recorder:
deliberately not built** — it would need loosening the audio-only
media permission and macOS Screen Recording access, against the
showcase-privacy design; use macOS **Cmd+Shift+5** and Jarvis never
records your screen. The **system check** also gains a read-only
**Mac health** row (macOS version, chip, RAM, disk free with a
low-disk warning; the Mac username is never shown).

## Showcase / cinematic mode — record Jarvis (v0.5.0)

For showing Jarvis to the world: a recording-friendly scene with the
humanoid enlarged over a dark mountain backdrop, big clean captions,
and everything private hidden. Enter with the **Showcase** chip, or
say/type it (typed and classic Talk run the UI; in real-time voice the
UI moves too and Jarvis answers in character):

| Say / type | What happens |
|---|---|
| `showcase mode` / `modo cinema` / `modo apresentação` | Cinematic mode: header, Settings, keys, chat and cards hidden; vignette + mountain ridges; big captions bottom-centre (vertical-crop safe); minimal `READY / LISTENING / THINKING / SPEAKING` status. |
| `Rise, Jarvis` / `Acorda, Jarvis` | Wake ritual: humanoid materialises over an original ambient swell generated live in the app (no copyrighted track — safe to record; Settings toggle/volume/preview, ducked under speech, fades out alone or on good-night), greeting by time of day — "Rising now, Sir. Good evening. What do you need, Sir?" |
| `Good night, Jarvis` / `Boa noite, Jarvis` | Closing ritual: calm sign-off line and the scene dims for the final shot. (A bare `boa noite` without "Jarvis" is still the briefing.) |
| `Jarvis, where do you live?` / `onde vives?` | Lore beat: the fictional green-stone temple on a mountain ridge, on the road to Mont Blanc — labelled as invented in the line itself, never presented as fact. |
| `9:16 guide` / `mostra a guia vertical` | Dashed 9:16 safe-frame overlay for vertical crops (also the **9:16 guide** button in the top-right, which fades until hovered). |
| `demo script` / `roteiro de demonstração` | Guided 60–90s teleprompter (EN/PT): hook → wake → system check → walk me through my agents → watchtower ("what have you noticed?", counts-only on camera) → briefing teaser → lore → closing. Leo says each line for real; `next line` / `próxima linha` or the buttons advance. Full text: [SHOWCASE-SCRIPT.md](SHOWCASE-SCRIPT.md). |
| `exit showcase` / `sair do modo cinema` / **Esc** | Back to the normal interface. |

Privacy on camera, by design: entering showcase closes Settings and
hides any panel already open; captions redact API-key shapes, emails
and file/vault paths; the system-check panel shows "vault set", never
the path; personal briefing data only appears if Leo explicitly runs
the briefing in showcase (check `Memory/briefing.md` before filming
that — the demo script uses a safe teaser question instead). Demo
data stays labelled demo, and agent counts/status are the honest
roster, never staged numbers. Motion design (`renderer/motion.js`,
from the @lucas_ddesign reel Leo shared): entering showcase or
"Rise, Jarvis" pulls the camera back from close on the humanoid to
reveal the scene, the mountain ridges and humanoid parallax gently
with the pointer, captions reveal word-by-word through masks timed
roughly to the voice (redaction still happens first, words render as
text only), HUD panels wipe in, and a subtle static grain + glow sits
over the backdrop — transform/opacity only, no blur loops, so it
stays smooth on the Intel Mac. Reduced-motion settings disable the
materialise, pullback, parallax and caption animations. Recording
checklist + the immersion bot team:
`jarvis-agents/SHOWCASE.md` and `jarvis-agents/agents/`.

Vault files behind this (templates in `vault-template/Memory/`):
`briefing.md` (Muse writes it from Gmail/Calendar/Garmin/commitments and
syncs it via the private `jarvis-memory` repo; the app only reads) and
`agents.md` (one last-report line per agent). Every shipped improvement gets
a dated line in `renderer/changelog.js` in the same change — that file is
the only source of the briefing's improvements count.

## Security notes

- API keys: local only, never commit, never paste into chats or repos.
- Personal vault notes: keep the vault private; code can be public, your
  life never goes in a public repo.
- Approval gates are in Jarvis's system prompt (spending, deleting,
  publishing, messaging others need Leo's explicit approval). The app
  cannot book, buy or message anyone; its only Mac actions are the
  approval-gated hands below (Trash, never permanent deletion).

## Honest limits of this prototype

- Quick-glance cards (training/flights/snus/briefing) are **demo data** —
  edit `renderer/index.html`/`app.js`; live Garmin/email data stays in Muse
  and reaches the app only through `Memory/briefing.md` in the vault.
- Chat history and settings persist locally; no cloud sync.
- Model names may change; pick from the dropdowns or edit `renderer/brain.js`.
- API usage costs money per message on your provider accounts. Start with
  one cheap model (e.g. Muse Spark or gpt-6-luna) and watch usage.

## Develop / test

```sh
npm test        # 21 unit suites: brain, hands, sync, keys, models, voice, particles, rituals, personality, realtime, showcase, watchtower, wakemusic, handsmode, localvoice, council, office, motion, floating, secondbrain, fetchbinding
npm start       # run the app
```

## Jarvis hands: acting on your Mac (approval-gated)

Yes, Jarvis can access your MacBook — through this app, with rules:

**Read-only, runs freely** (buttons on the Mac health card):
- **Check my Mac** — macOS version, chip, RAM, disk used/free, largest home
  folders, login items; the scan is fed to the brain for recommendations.
- **What apps do I have?** — every app in /Applications and ~/Applications
  with sizes, largest first.
- **What's eating my storage?** — disk summary + biggest folders.
- **Show caches I can clear** — ~/Library/Caches entries over 10 MB.
- Type `search the web for ...` to open a web search.

**Destructive, always asks first:** type `delete app 3` or `delete cache 2`
from a list Jarvis just showed. Jarvis displays the **exact path and size**
and waits for your confirmation. Items go to the **Trash** (recoverable),
never permanent deletion, never `rm -rf`. System apps and anything outside
/Applications or ~/Library/Caches are refused in code, even if asked.
Documents/photos are never deleted by Jarvis. Every action is logged to
your vault journal (`Memory/journal/`).

**Route chosen:** intent buttons + typed commands, not brain-issued tool
calls — the brain recommends, Leo decides, the app executes. Safer and robust.

**macOS permissions:** first scan may prompt for access to folders
(Downloads/Documents/Desktop) — allow what you want scanned. Login-items
listing uses System Events automation (macOS may ask to allow Jarvis to
control System Events). Full Disk Access (System Settings → Privacy &
Security) is optional and only widens scans; Jarvis works without it.


## Real-time voice + personality (v0.3.0, Phase 1+2)

Tap **Talk** once: with a ChatGPT (OpenAI) key saved, Jarvis opens an
OpenAI Realtime WebRTC session (`gpt-realtime-2.1-mini`, voice `cedar`,
masculine; refined British accent steered by instructions). Speak
naturally, pause, and he replies aloud; **interrupt him mid-sentence**
by speaking — server VAD cancels his response and buffered audio is
muted. Conversation context and shared vault memory carry across
exchanges; transcripts appear in chat and are journalled to the vault.
Tap Talk again to stop — the microphone is released. If realtime fails
for a transient reason (network, model retired), Jarvis says so and
falls back to classic record/transcribe Talk automatically. If it fails
because of the key, credits or microphone permission, Jarvis says so and
does **not** start classic Talk, which needs the same key and mic.
Toggle in Settings: "Real-time voice".
Wake word ("JARVIS") is intentionally **not** always-on yet: it would
keep the mic hot and drain the laptop battery; push-to-talk remains,
with a visible STATUS indicator. Cost note: realtime audio is
pay-per-use on Leo's OpenAI key, so keep an eye on usage in the OpenAI
dashboard and set a spending limit there. No paid live tests were run
in development; first live test is Leo's, with his key, by choice.

Personality is centralised in `renderer/personality.js` and shared by
every brain and voice mode: calm refined British butler, dry ironic
humour (Leo's choice, sparing, dropped for serious topics), addresses
Leo as "Sir" / "senhor", English by default, Portuguese understood and
answered in Portuguese, concise, challenges respectfully, never invents
or claims actions not performed, approval gates unchanged.

### Advanced personality (v0.4.0)

Jarvis's character is now the full spec — dry British humour inspired by
Tony Stark's JARVIS: intelligent, sophisticated and composed, subtle
British sarcasm, quiet confidence, impeccable manners, loyal, observant
and occasionally cheeky, emotionally aware, respectfully challenging,
never excessively agreeable or artificially enthusiastic. Sarcasm is
natural, sparing and straight-faced (never explained unless asked);
witty observations about Leo's habits, decisions and ambitions may draw
on relevant memories; accuracy and usefulness always outrank humour,
and emergencies, health worries and emotional distress get a calm,
serious, supportive Jarvis with the wit switched off. The voice is a
refined British, calm, mature, masculine delivery with controlled
pacing, natural pauses and subtle intonation — sarcasm deadpan, never
exaggerated or theatrical.

**Settings → Jarvis personality** has one slider (0–10) per trait,
saved on the Mac in local storage (`settings.personality`) so they
survive restarts, with a **Reset personality defaults** button:

| Trait | Default | Trait | Default |
|---|---|---|---|
| Intelligence | 10 | Humour | 5 |
| Professionalism | 9 | Proactivity | 8 |
| Confidence | 9 | Emotional awareness | 9 |
| Sarcasm | 4 | | |

The same centralised instruction (core character + your trait levels)
goes to **every provider** (Muse, Claude, ChatGPT — chat, briefing
addendum and research alike) and to **real-time voice**; classic
**TTS** gets delivery-only instructions from the same module, so the
sliders steer voice and intonation while the written reply is read
faithfully, with no added words (only the delivery traits —
professionalism, confidence, sarcasm, humour, emotional awareness —
steer TTS; intelligence/proactivity shape what Jarvis says, not how
a written reply is read). Changing personality, the formal
senhor/sir toggle, or vault sharing during a live real-time session
ends that session so the next Talk uses the new character and never
keeps vault notes you just stopped sharing. Sliders tune flavour
only: a trait line (e.g. Sarcasm 0) wins over the general style
description, but sliders can never switch off honesty, the approval
gates, or the serious-topic rules, and stored values are
validated/clamped on load so a corrupted settings blob falls back
to the defaults above. The formal toggle also covers Jarvis's own
app messages (no stray "Sir" when it is off).

### Reply language + serious turns (v0.4.1)

**Settings → Reply language**: **Auto** (default — English by default,
Portuguese answered in Portuguese, as before), **British English
(en-GB)**, or **Brazilian Portuguese (pt-BR)**. A pinned language
holds even when you write/speak in the other one, unless you
explicitly ask for another language in that request. The pin applies
to every brain, real-time voice and spoken replies (TTS pronounces
pt-BR naturally and never translates the written reply), persists in
local storage (`settings.replyLanguage`), and changing it ends a live
real-time session like other personality changes.

**Serious turns**: on a health / emergency / distress message
(English or Portuguese — e.g. chest pain, panic attack, "estou
chorando"), sarcasm and humour are force-disabled for that reply and
its spoken delivery, however the sliders are set; Jarvis is calm,
clear and supportive, practical first. Detection uses strong phrases
only, so normal chat (leg day, deadlines, heart-rate data) never
trips it, and the core serious-topic rule still covers anything it
misses. (Adapted from a ChatGPT personality-module draft Leo shared:
its sarcasm slider and serious flag were adopted in this stronger
form; its en-GB default was not — Auto preserves language-matching.)

### Rollback
Previous working version is v0.10.0 on GitHub (v0.10.1 fetch fix and v0.11.0 temple scene ship together). If you
installed from a git clone, roll back by quitting Jarvis (Cmd+Q), then in
Terminal paste separately: `git log --oneline -5`, note the previous
commit, `git checkout <commit>`, `npm start`. To return:
`git checkout main && git pull && npm start`. If you installed from a
zip, download the older zip instead — a zip folder has no git history.
Settings/keys/history in local storage are untouched by rollback.

## Clean remake from zero (v0.13.0)

One calm column: slim header, small presence, clear chat in the centre with the typing box always at the bottom, subtle static mountain silhouettes (no heavy animation, Intel-Mac light). Clutter cards removed; features remain in the top menu and chat commands. Memory is front and centre: a status pill (honest connected / not connected) and an in-chat setup flow for the private `jarvis-memory` vault — copy the clone line, choose the folder, sync, then tell Muse in chat “memory repo ready”. See MEMORY-BRIDGE.md.

## Morning identity + verdict ritual (v0.14.0)

Inspired by reel DfcPxrCR68s (a Claude Code Jarvis that recognises its
owner by face, then briefs weather/agenda/inbox/news and waits on
standby). Honest version here: the "Bom dia, Jarvis" briefing opens
with a brief identity check that confirms only the local session on
Leo's Mac — **no camera, no facial recognition, no biometric
template is ever created**. It then gives a one-line Since-yesterday
verdict derived only from `Memory/briefing.md`: "Sem desvios
relevantes" only when inbox+commitments sections are present,
the note is updated today/yesterday and no non-negative items
remain; attention items counted, "no vault data yet"
when there is no note — never a fake all-clear. Orb label reads
Falando/Speaking during the briefing and Em espera/Standby after.

## Living orb (v0.16.0)

Leo's design direction: the centre dots keep moving slowly when he
does nothing — light on RAM/CPU — and move like Jarvis is thinking,
alive, once he starts talking or typing.

- **Idle:** gentle drift and breathing, 200 particles, ~20fps,
  DPR 1, pauses when the window is hidden, static frame under
  prefers-reduced-motion.
- **Typing / listening / thinking / speaking:** energy surges
  (swirl, radial pulse, glow, 30fps only while active) with smooth
  transitions between states; typing settles back to idle drift
  after ~2s. Particle arrays are reused — no per-frame allocation.
- **Layout:** orb, status word and Talk button no longer overlap.
- **Replies** render safe markdown (bold/italic/lists/code) instead
  of raw `**` marks; all model text is escaped first and no raw
  HTML or links from a brain can reach the page.
- **Look:** deeper blue background; right rail reordered — Galway
  weather and Today on top, shorter news, agents last.

## Clean front end + right rail (v0.15.0)

Leo photographed v0.14 and called it messy: 16 menu chips across the
top, the brain selector over the chat, and the memory setup panel
expanded even though memory was connected. v0.15 fixes exactly that:

- **Header:** JARVIS, the Memory pill, one quiet **Menu** button and
  **Settings**. Nothing else.
- **Drawer:** the 16 chips (Início, Briefing, Saúde, …), the brain
  selector and Mac health live in a hidden drawer behind Menu — same
  buttons, same handlers, hidden not deleted. Esc or clicking outside
  closes it.
- **Memory:** once connected, the setup panel collapses to the header
  pill; tap the pill to reopen it (sync lives there). Sync results
  always re-open it so nothing is hidden. Not connected = panel shown.
- **Right rail** (Leo asked for weather, news and the agents):
  - **Galway weather** — live from Open-Meteo (free, no API key):
    temperature, condition, wind/gusts, source + update age.
  - **News** — real headlines from BBC World, BBC Business, BBC
    Technology, G1 Brasil and NYT World, fetched by the main process against a
    fixed allowlist (the renderer cannot supply a URL), each labelled
    with source and age; click opens the article in your browser.
  - **Agents** — the compact roster; status only from your vault
    `Memory/agents.md`, so nobody is shown working without a report,
    and Publisher/Inbox always show "needs your OK".
  - **Today** — Galway clock/date and memory status.
  Weather/news are cached with timestamps and refreshed every
  30 minutes; offline shows the last update labelled as such, and
  with no cache it says unavailable — headlines and weather are
  never invented. The rail hides on narrow windows, in showcase
  mode and in mini mode, so the chat stays central and filming
  stays clean. No backdrop blur or heavy animation: Intel-Mac light.

- **Panels, not copied messages:** clicking a menu item opens a real
  screen inside Jarvis (composer and right rail stay, ← Início goes
  back). **Projetos** shows the building of Jarvis itself with real
  charts — a donut of the seven build stages (overall figure derived
  from done/current/next and labelled an estimate), orbit rings per
  stage, versions built over time, and agents by status — plus the
  channel status from your vault. **Briefing, Saúde, Flights, Snus
  and Memória** are honest panels fed only by `Memory/briefing.md`
  in your vault, with a clear "no data yet" state until Muse writes
  it there. Agentes, Office, Watchtower, Second brain, Hands,
  System check and Connections open their existing views in the
  same panel screen, silently — no chat message is copied or spoken
  on a click.
