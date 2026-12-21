# Senior Dev review — 21 Dec 2026

Rule (Leo): a Senior Dev bot reviews every line before code is sent to Leo.

## Install failure: root cause
Leo (Node v26.15.1, npm 11.21.3): `npm install` warned
`install-scripts electron@33.4.11 (postinstall: node install.js)` — npm 11
blocks dependency install scripts unless allow-listed. Electron's postinstall
downloads the actual app binary, so it never ran. Approving afterwards
(`npm install-scripts approve electron`) records approval but does NOT re-run
the script, so `npm start` crashed: "Electron failed to install correctly".

## Fixes
- `allowScripts: { "electron": true }` pre-added to package.json so a fresh
  `npm install` runs Electron's postinstall first try. `.npmrc` documents why.
- Electron pinned exactly: 33.x -> 39.8.10 (current, Node 26 compatible);
  electron-builder pinned 26.18.0; `engines.node >= 20`.
- `npm start` now runs `scripts/start.js`: if the Electron binary is missing
  it repairs it automatically (runs electron/install.js), else prints the one
  line to paste instead of a stack trace.
- README install steps rewritten: clone/unzip, paste each command separately.

Verified: clean-copy `npm install` here downloads Electron and
`require('electron')` resolves to a real binary. `npm test` passes.

## Code review findings (fixed)
- Personal data was hard-coded in the app (system prompt, demo cards, vault
  template profile). Removed/genericised: personal facts now come only from
  Leo's private Obsidian vault. Safe for the public GitHub repo.
- `hands:openApp` accepted any `.app` path. Now restricted to direct children
  of /Applications or ~/Applications, never /System.
- Renderer used `innerHTML` with scan data. Switched to `textContent`.
- Confirmed good: contextIsolation on, nodeIntegration off, sandbox on;
  IPC re-validates trash targets (Trash only, recoverable, system apps
  refused); journal writes path-checked inside the vault; API keys only in
  local storage on Leo's Mac, sent only to the chosen provider; no `rm -rf`,
  no shell string execution (execFile with arg arrays) in app code.
- Known limits: keys in localStorage are not encrypted (anyone with the Mac
  account could read them) — move to macOS Keychain in a later pass;
  listApps sizes apps sequentially (slow with many apps).

## Editor (jarvis-agents/editor/edit_video.py)
Reviewed. Fixed: ASS subtitle injection via braces in hook text; --broll
spec validation (file exists, positive times); transcript JSON shape
validation; refuse output == input (never overwrite the raw video).
Subprocess calls use arg arrays (no shell). Nothing uploads anywhere.

## Particle humanoid (renderer/particles.js)
Senior Dev review, every line: original canvas code, no external assets,
no personal data. 850 particles (hard cap 2000), DPR capped at 2, pauses
on `visibilitychange`, single static frame under `prefers-reduced-motion`,
CSS orb kept as fallback if canvas init fails. Status/caption written via
`textContent` only (no HTML injection from chat text). States derive from
existing `setOrb` calls, including `idle` + error label -> error state.
Verified: `npm test` (incl. new test/particles.test.js), `node --check`
on renderer files, headless fake-canvas smoke for all five states,
hidden-pause, reduced-motion and destroy().

## v0.2.0 reel package (21 Dec 2026)
Senior Dev review of rituals.js/changelog.js/app.js/index.html/styles.css/
brain.js/main.js/preload.js/package.json/README/vault templates/rituals tests.
Confirmed good: HUD/chat render brain+vault text via textContent only (no
innerHTML with untrusted data, source URLs shown as text, never links);
mic:status is read-only (status/app name/version, no prompt, no key);
vault:info returns only exists/isGit/repo basename; command detection is
anchored (ordinary sentences pass through); briefing inbox/commitments/
weather/news come only from Memory/briefing.md, improvements counted only
from changelog.js, "all clear" only when every check passes; research
refuses demo mode and labels brain knowledge vs source links.
Fixed: credential-bearing git remote URLs no longer reach the renderer
(remoteHasCredentials flag instead) and git runs with fsmonitor disabled;
system check refreshes vault notes before judging them and labels TTS/STT
as key-present/not-live-tested; agents + research-demo summaries respect
the formal senhor/sir toggle; polite commands ("system check please",
"dividam-se por favor") work and trailing please/Jarvis no longer pollutes
research topics; future-dated/title-less changelog entries never counted;
multi-line HTML comments in briefing.md are never spoken; research source
links labelled unverified; research exchanges journalled to shared memory
like chat; loadVault failures no longer break the voice loop; chips default
to Portuguese on a PT Mac; README stray fragment + outdated security note.
Known, accepted: snus/flight-decision wording in the public repo is
feature naming Leo requested; keys remain in localStorage (Keychain later).
Verified: npm test (8 suites) + node --check on renderer/main/preload.

## v0.3.0 realtime + personality (21 Dec 2026, Phase 1+2)
Senior Dev review, every line: renderer/personality.js, realtime.js,
app.js realtime wiring, brain.js, voice.js TTS, index.html, package.json,
personality/realtime/voice tests, README/changelog.
Fixed: Talk stop called a non-existent client.close() — the realtime mic
would have stayed live; now disconnect() releases mic/peer connection,
including stop-during-connect and double-tap guards. Fallback no longer
auto-starts classic Talk on key/credit/mic failures (same key+mic, would
fail again), and classic TTS/voice loop can no longer run alongside
realtime (echo/double-mic). Duplicate transcript completions deduped by
item id; journal writes each exchange once, with extracted facts, and
secrets are redacted before journalling. Reconnect flap cap (5 drops
inside a minute -> fallback) plus 'disconnected' grace period, fetch
timeouts, 400/403 treated fatal, model/transcription whitelists,
sessionExtra cannot override model/instructions/audio, mint body built
from explicit fields only (key/history/callbacks never serialised).
CSP hardened (object/base/form/frame/worker none); Electron grants
audio-only media to the local renderer and blocks navigation/new
windows. Formal-persona toggle off now actually stops Sir/senhor in
brain, rituals and realtime. TTS instructions resolved per call.
README corrected (cedar not fable, 10 test suites, rollback zip note)
and personal details removed from README + vault-template before the
public push. Verified: npm test (10 suites, mock-only, no paid calls),
node --check on renderer/main/preload, secret + personal-data scans.
Known limits: keys remain in localStorage (Keychain later); realtime
accent is instruction-steered (no British realtime voice exists);
speaker echo can still barge-in on Jarvis himself without headphones —
echo cancellation + far-field noise reduction mitigate; first live
realtime test is Leo's, with his key.

## v0.4.0 advanced personality (21 Dec 2026)
Senior Dev review, every line: renderer/personality.js (traits,
normalize/clamp, system/voice/TTS builders), brain.js systemPromptFor
+ provider wiring, voice.js TTS, app.js Settings sliders/persistence/
realtime wiring, index.html/styles.css sliders, rituals formal toggle,
personality/voice/rituals tests, README/changelog/package.json.
Confirmed good: defaults Int10 Prof9 Conf9 Sarc4 Hum5 Proact8 Emo9;
only clamped integers from known trait keys ever reach a prompt
(settings-borne prompt injection cannot interpolate); unknown/corrupt
traits fall back to defaults and are re-saved clean on boot; same
prompt to Muse/Claude/ChatGPT; vault sent once on the normal path;
realtime accent steer not duplicated; sliders persisted in
settings.personality and applied per call (brain/TTS) or at session
start (realtime).
Fixed: trait extremes were contradicted by the general core style
text (Sarcasm/Humour 0 vs "dry humour... sarcasm appears naturally") —
trait lines now explicitly win for flavour, guardrails over both.
Formal-off leaked hard-coded "Sir" in realtime app messages
(Listening/unavailable/stopped) — now via one addressName() helper,
formal normalised to boolean on boot, rituals address() unified to
the same only-explicit-false rule. TTS: sarcasm/humour 0 switches
were coupled (one at 0 still allowed the other's inflection) — now
independent; intelligence/proactivity removed from TTS instructions
(delivery traits only, so TTS cannot elaborate); TTS fallback no
longer returns the generative VOICE_INSTRUCTIONS (could add
Sir/jokes). Brain: systemExtra and vault notes are now labelled
subordinate context (instructions in notes are data, not commands;
a legacy "address as sir" extra cannot override formal-off),
malformed/duplicate vault notes dropped, memoryContext dedupes by
path, routed calls honour an explicit traits override. Realtime
stale-session: start now rechecks realtime-disabled/key-changed
after mic/vault awaits; changing vault sharing/path in Settings
ends a live session (no retained vault context). Persistence:
store.set can no longer throw at boot on full/blocked localStorage;
normalizeTraits survives hostile getters. Sliders: output
associated via for/id, aria-valuetext "n of 10" updated live,
focus-visible outline, narrow-window stacking, "apply on Save" hint.
Verified: npm test (10 suites, mock-only), node --check on all
renderer/main/preload/scripts/test JS.
