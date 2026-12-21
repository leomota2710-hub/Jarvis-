# Memory bridge — Muse (chat) ⇄ Jarvis Mac app

One memory, two homes. The Obsidian vault is the memory; a **private**
GitHub repo named `jarvis-memory` is the bridge. The public app repo
(`Jarvis-`) is code only — personal notes never go there, and the app
refuses to sync to it.

```
Muse in chat ──GitHub connector──► private jarvis-memory repo ◄──git sync── Jarvis Mac app (vault)
```

## Leo's 3-step setup (once)

1. **Create the private repo.** github.com → **+** (top right) → **New
   repository** → Repository name: `jarvis-memory` → select **Private** →
   tick **Add a README file** → **Create repository**.
2. **Clone it as your vault.** In Terminal paste the clone line Jarvis
   gives you in chat, then in the app: **Settings → Obsidian vault folder
   → Choose…** → pick the `jarvis-memory` folder → **Save**. Copy the
   `vault-template/` contents into it if you want the starter notes.
3. **Let Muse in.** Open the Muse GitHub App repository selection
   (Jarvis sends the link in chat), tick **jarvis-memory** (keep `Jarvis-`
   ticked too), save, then tell Jarvis in chat: "memory repo ready".

Daily use: app **Settings → Sync memory now** pulls Muse's updates and
pushes yours (commit → pull --rebase → push, your normal git login, no
tokens stored in the app). Sync before and after long sessions on either
side. Journal entries are append-only per day, so conflicts are rare; if
one happens the app stops, aborts the rebase, and keeps your notes safe
in a local commit — nothing is overwritten.

## Muse side (how Jarvis in chat uses it)

Once Leo selects `jarvis-memory` for the Muse GitHub App, Muse
verifies access with a read (`get_file_contents` on `Memory/profile.md`),
then:

- **Reads** `Memory/profile.md` + `Memory/decisions.md` for context and
  the latest `Memory/journal/YYYY-MM-DD.md` for recent facts, via the
  GitHub connector read tools — same files every brain in the app reads.
- **Writes** by appending dated journal entries and decision lines with
  `push_files` (snapshot push), one small commit per update, message
  `Jarvis memory: <what changed>`. Append-only journal; never rewrite
  Leo's notes, never delete.
- **Never** writes API keys, passwords, passport/financial identifiers,
  or anything Leo has not shared for memory. Private repo ≠ safe for
  secrets.
- If the repo is not selected/accessible, Muse says so and re-sends the
  selection link instead of pretending to sync.

## Security rules (enforced in code, `sync.js`)

- Sync target must be a repo named `jarvis-memory`; the public `Jarvis-`
  repo and any other remote are refused.
- Remote URLs with embedded credentials are refused; the app stores no
  tokens and uses Leo's existing git credentials (SSH key / credential
  helper). `GIT_TERMINAL_PROMPT=0`, so sync never hangs on a prompt.
- Local changes are committed before pulling; a conflict aborts the
  rebase and pushes nothing.
- Vault `.gitignore` excludes Obsidian workspace state, trash, `.env*`
  and `*.key`.
