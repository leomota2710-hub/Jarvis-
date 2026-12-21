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

## v0.4.1 reply language + serious turns (21 Dec 2026)
Gap analysis vs the ChatGPT personality module v1.0.0 Leo shared
(page text only; ZIP was binary/inaccessible and not fetched):
already present here — sarcasm slider (default 4, one of 7 traits),
normalize/clamp, rebuild-from-base builders, zero-disables-humour,
safety never replaced. Adopted, strengthened: (1) explicit
reply-language selector auto/en-GB/pt-BR — default AUTO, not the
module's en-GB, so Leo's EN/PT matching is preserved; a pin holds
against the other language unless Leo explicitly asks otherwise in
that turn; wired into system + realtime voice + TTS pronunciation
(TTS never translates), persisted settings.replyLanguage, normalised
on boot/save so only the enum reaches a prompt. (2) serious flag in
the personality API (options.serious on all three builders):
force-zeroes sarcasm/humour trait lines and TTS levels plus an
explicit override line, only exactly-true counts, sliders unmutated.
Conservative sensitive-turn detector (strong EN/PT health/emergency/
distress phrases, accent-insensitive; bare pain/sick/dead/hospital
do not match) wired into brain routed/direct turns and TTS delivery;
explicit serious:false overrides it; realtime keeps the in-prompt
serious-topic rule (long-lived session). Fallback prompt (personality
module missing) also honours pin + serious + formal-off.
Verified: npm test (10 suites, mock-only, no paid calls) incl. new
personality tests (normalisation/injection, pins, serious override,
detector positives/negatives EN+PT, provider/TTS wiring, Settings
UI persistence), node --check, secret/personal-data scans.

## v0.5.0 showcase/cinematic + immersion (21 Dec 2026)
Senior Dev review, every line: renderer/showcase.js, test/showcase.test.js,
SHOWCASE-SCRIPT.md, app.js/index.html/styles.css/personality.js lore,
changelog.js/package.json/README, jarvis-agents director/cinematographer/
sound-designer/scriptwriter-showrunner briefs, SHOWCASE.md, agents README.
Remote was still v0.4.0 (4826c13), so this push also carries the reviewed
v0.4.1 reply-language/serious-turn work; no other bot's work reverted.
Confirmed good: anchored EN/PT commands, Esc exit, Settings closed and
header/chat/cards/caption/status chrome hidden in showcase, captions and
demo panel textContent-only (no innerHTML with transcript text), system
check shows "vault set" on camera, lore labelled fictional in-line and in
both prompts, 86s EN/PT teleprompter is guidance over real commands (no
staged counts), reduced-motion kills materialise/dim transitions, backdrop
is static CSS gradients/clip-path (Intel-Mac friendly; only cost is the
2.2s materialise blur), realtime transcript captions redacted and classic
TTS cannot double-speak over realtime.
Fixed: bare "good night" (no Jarvis) hijacked ordinary chat into a dimmed
showcase — now needs Jarvis, symmetric with "boa noite"; bare "guide"/
"guia"/"a guia" hijacked — qualifier/verb now required; demo next/prev/
exit silently swallowed chat while the teleprompter was closed — now
ordinary chat reaches the brain; vault agent last-reports (can carry
personal specifics) no longer render on camera in showcase; caption
redaction hardened (password/api-key "is X" and bare values, card/IBAN
numbers, URL key params, relative Documents/Desktop/Downloads paths,
shorter bearer tokens) without over-redacting dates/times/counts; Esc no
longer exits showcase when the Settings dialog owns it; materialise timer
race on quick exit/re-enter; statusLabel "No errors" no longer reads
ERROR; caption limit NaN-safe; realtime instructions now say showcase UI
commands are app-handled and the teleprompter is never read aloud.
Verified: npm test (11 suites, mock-only, no paid calls) incl. new
regression tests, node --check on renderer/main/preload/test JS,
secret + personal-data scans (showcase/agents files add no personal
specifics beyond Leo/Sir/Galway/Mont Blanc lore; test fixtures only).
Known limits: briefing/research HUD in showcase is explicit-command only
and can show personal data if Leo runs it on camera (README/demo warn);
faint showcase control bar and teleprompter are visible in a full-screen
recording by design (keep outside the 9:16 crop); keys remain in
localStorage (Keychain later).

## v0.9.0 floating mini + avatar colours + connections (21 Dec 2026)
Senior Dev review, every line: renderer/floating.js + test, main.js
window:setMini, preload setMiniMode, app.js mini/connections/avatar/
system-check wiring, index.html chips/Settings, styles.css mini +
accent variables, particles setAccent, personality honesty lines,
changelog/README/package.json, plus collateral motion.js/test and
watchtower/handsmode test updates. Remote base v0.8.0 (41eea63).
Confirmed good: connections model takes booleans only (a key string
is never counted or echoed), WhatsApp/Gmail/Calendar/Notion/Zapier/
Spotify labelled via Muse chat, screen recorder not built and no
desktopCapturer/getDisplayMedia anywhere, avatar colours validated
#rrggbb only into CSS/canvas (error state stays red), mini hides
chat/settings/cards/HUD, connections counts-only in showcase, Mac
health row never reads the username, commands anchored EN+PT.
Fixed: connections summary hardcoded Sir (formal-off + PT now
honoured, counts NaN-safe); mini IPC failure desynced layout/window
(could hide the expand button inside a still-mini window) — failure
now leaves state untouched and says so, connections panel no longer
renders into mini-hidden HUD; scenes exclusive both ways (entering
showcase expands mini; Settings dialog with keys never rides into
the floating window on a voice command); main restores exact window
via getNormalBounds + maximized/full-screen flags, floats on all
Spaces, IPC sender validated; clampBounds zero-coordinate bug on
secondary displays; PT command gaps (alternar modo flutuante, entra
em modo mini, sai do modo mini, fica por cima, mostra-me) and
trailing please/por favor; hostile-getter avatar storage; Mac
health "undefined" product and out-of-range disk %; README test
count 18 -> 19 suites. Verified: npm test (19 suites, mock-only),
node --check on all JS, secret scan (prefixes/fixtures only) and
personal-data scan clean. Known limits: first live mini-mode test
is Leo's on his Mac; keys remain in localStorage (Keychain later).

## v0.10.0 second brain + capture (21 Dec 2026)
Senior Dev review, every line: renderer/secondbrain.js + test,
vault-template Templates/Inbox/Wiki/Home, main.js/preload.js
vault:appendInbox, app.js chip/typed/realtime wiring,
brain.js Templates exclusion, personality/changelog/README/
package.json. Remote base v0.9.0 (cf78e5f).
Confirmed good: anchored EN+PT capture syntax (ordinary chat
passes through), showcase counts-only with capture thought + ack
captions off camera (partial transcripts suppressed), counts only
from real vault files read (first-200 cap labelled), template list
present/missing, wiki AI-proposed/Leo-approved with no vault
rewrite/delete path, Templates/ excluded from brain memory.
Fixed: the new IPC write surface was lexical-path-only — a
symlinked Inbox/ or daily file could redirect the append outside
the vault, impossible dates (2026-02-30) filed, a missing vault
folder was silently recreated by mkdir, errors carried absolute
paths, and any webContents could call it. Journal + inbox now
share vaultappend.js: vault must already exist, fixed subfolder,
real calendar date, symlink refused at every step + O_NOFOLLOW,
single-bullet entry shape for capture, sender checked, main
redacts secrets again, generic path-free errors, new files 0600;
real-filesystem tests cover symlink/date/shape attacks.
Redaction strengthened (password/senha/api-key phrases, card,
IBAN, URL key params) and persisted history now carries the
redacted capture thought (typed + realtime), never the raw one.
Capture filed by Leo's local date (was UTC — wrong day after
midnight in summer; journal likewise), exact thought no longer
loses trailing please/Jarvis, >2000-char thoughts flagged as
trimmed in the saved line, quiet-realtime refusals always shown
in chat (ack is never the only word when nothing was saved),
empty-but-real vault reads connected with zero counts (capture
ready), capped template state says "not seen in first 200" not
"missing", Wiki README and Templates/ links no longer inflate
wiki/link counts, vault toggles normalised on boot and the hands
journal respects writeMemory. Verified: npm test (20 suites,
mock-only), node --check on all JS, secret + personal-data scans.
Known limits: symlinked vault subfolders are refused (capture
fails honestly rather than following them); keys remain in
localStorage (Keychain later); first live capture/second-brain
test is Leo's on his Mac.

## v0.10.1 + v0.11.0 (21 Dec 2026)
Fetch-binding hotfix, input-after-Rise, Settings pinned, and the
dark-green mountain-temple scene (reference reel DgOZWC8hN2a).
Senior Dev reviewed; first temple pass failed on framing/walkthrough/
untested draw, second on default colour/gold remnants/framing/docs —
all fixed and re-reviewed before push. 21 test suites pass.
