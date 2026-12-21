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
