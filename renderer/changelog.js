// Jarvis changelog: real shipped improvements only, newest first.
// The morning briefing counts these honestly ("N improvements since
// yesterday") — never invent entries here. Add one line per shipped
// improvement, dated the day it landed, in the same commit as the work.
// Works in renderer and Node (tests).
(function (global) {
  'use strict';

  const CHANGELOG = [
    { date: '2026-12-21', title: 'Clean remake from zero (v0.13.0, Leo artistic freedom, example reel DgYrxmhOBVn clean layout): one calm column, chat centre, subtle static mountains, clutter cards removed, memory status pill + jarvis-memory setup flow in the chat, honest connected/not-connected state' },
    { date: '2026-12-21', title: 'Light mountain-god design (v0.12.0, ChatGPT design Leo approved, rebuilt light for Intel Mac): static 59KB WebP backdrop cropped from the design photo, dark-green/orange glass cards (Galway clock, Recuperação, Hoje, Agentes), Portuguese menu; canvas capped 24fps/220 particles/DPR1, backdrop blur off, pauses hidden, reduced-motion static; bottom typing area always visible including after Rise; v0.11 fetch/input/Settings fixes kept' },
    { date: '2026-12-21', title: 'Mountain-temple scene (v0.11.0, reference reel DgOZWC8hN2a): dark-green valley, classical temple on the ridge, mist and moon drawn in canvas; emerald particle head-and-torso with laurel/mantle replaces blue nebula and golden backdrop; Rise greeting, temple lore, dim-the-lamps good night, and walk-me-through-my-agents narration EN+PT' },
    { date: '2026-12-21', title: 'Fetch binding hotfix (v0.10.1): window.fetch was extracted unbound in realtime/brain/voice/localvoice and called with the wrong receiver, so Chromium threw "Illegal invocation" live on v0.9 realtime voice; fetch (injected or global) is now bound to the global object in all four modules, with strict-receiver regression tests (test/fetchbinding.test.js) covering injected and default-global paths' },
    { date: '2026-12-21', title: 'Second brain vault upgrade + HUD (v0.10.0, inspired by the Obsidian second-brain repos reel; original templates, no third-party code/skills installed): vault-template gains Templates/ (daily, zettel/atomic, source, decision, project — YAML frontmatter + wikilinks), Inbox/ capture folder and Wiki/ (index + AI-proposed/Leo-approved linked-notes rules), Home.md links them; "second brain"/"segundo cérebro" or the Second brain chip shows honest counts only from real vault files read by the bridge (notes/inbox capture days/templates present/wiki/wikilinks, first-200 cap labelled, not-connected stated plainly), template present/missing list, and "capture: <thought>"/"captura: <pensamento>" appends the exact thought to Inbox/YYYY-MM-DD.md only on that explicit command with vault writing on (honest refusal otherwise, secrets redacted); showcase counts-only, capture thought and realtime ack off camera' },
    { date: '2026-12-21', title: 'Floating mini mode + avatar colours + connections (v0.9.0, Kobi-inspired): "mini mode"/"modo flutuante" or the Mini chip shrinks Jarvis to a compact always-on-top draggable orb/humanoid (chat/settings hidden, Esc or "full mode"/"modo completo" restores the exact window); Settings avatar colour presets + custom colour persisted and applied to orb/particles; "connections"/"conexões" panel honestly labels brain keys/vault/local voice/hands configured-or-not (booleans only, never key values) and WhatsApp/Gmail/Calendar/Notion/Zapier/Spotify as via Muse chat, screen recorder not built (privacy — macOS Cmd+Shift+5); system check gains a read-only Mac health row (macOS/chip/RAM/disk-free, username never shown), counts-only connections in showcase' },
    { date: '2026-12-21', title: 'Motion design for showcase (from the @lucas_ddesign reel): eased pullback camera on entry/Rise, parallax mountain ridges + humanoid following the pointer, split-text captions revealing word-by-word through masks timed to the voice (redaction first, textContent only), HUD wipe/mask reveal, subtle static grain + glow — transform/opacity only, prefers-reduced-motion honoured' },
    { date: '2026-12-21', title: 'Agent Office + team missions ("agent office" / "escritório dos agentes" / "team mission: <goal>" / "missão da equipe: <objetivo>"): virtual-office rooms (Research/Build/Review/Studio/Operations) for the full 12-agent roster, Kanban board, Muse/Claude/ChatGPT brain routing by connected key, mission plans split research/build/design/review/approve — status only from Memory/agents.md, plans never execute from the panel, reports stripped in showcase' },
    { date: '2026-12-21', title: 'Council ("council: <idea>" / "conselho: <ideia>" / "test this idea"): one structured brain request argues pricing strategist vs skeptical client vs sector specialist, explicit disagreements/risks, keep/change/next-step synthesis, simulation-not-market-research caveat; demo refuses, showcase counts-only' },
    { date: '2026-12-21', title: 'Optional local voice provider for classic TTS (Settings, default off, localhost/private URLs only, e.g. VoiceStudio): tried first with honest OpenAI/system fallback note, system-check reachability row (info when off), Intel Mac + CC-BY-NC licence warnings' },
    { date: '2026-12-21', title: 'Hands / computer-control mode ("hands mode" / "what can you control?" / "modo mãos" / "o que consegues controlar?"): honest HUD — Guide + Dry-run available, Background + Drive NOT AVAILABLE on this Intel Mac / not built, five safety gates, no screen streaming or clicking, counts/labels only in showcase' },
    { date: '2026-12-21', title: 'Wake music on "Rise, Jarvis": original ambient swell generated live (no copyrighted track), Settings toggle/volume/preview, ducked under speech, fades on good-night' },
    { date: '2026-12-21', title: 'Great-men personality layer: Alexander, Caesar, Napoleon and Churchill bearing with a verified-quote bank (Settings toggle), misattributions banned' },
    { date: '2026-12-21', title: 'Watchtower operation view ("what have you noticed?" / "o que você percebeu?"): Calendar/Tasks/Inbox/Memory/Conflicts HUD from the vault briefing+agents notes only, possible-conflict flags from dated/timed lines, local-only next-step approval cards, counts-only in showcase' },
    { date: '2026-12-21', title: 'Reply-language selector (Auto / British English / Brazilian Portuguese) and serious-turn mode that switches sarcasm and humour off automatically' },
    { date: '2026-12-21', title: 'Showcase/cinematic mode for recording: hidden chrome, big redacted captions, 9:16 guide, Rise/Good-night rituals, Galway Bay lore, guided 86s demo teleprompter (EN+PT)' },
    { date: '2026-12-21', title: 'Advanced Jarvis personality: adjustable trait sliders (Settings) across every brain, real-time voice and TTS' },
    { date: '2026-12-21', title: 'Real-time interruptible voice (OpenAI Realtime WebRTC) with classic Talk fallback' },
    { date: '2026-12-21', title: 'Centralised British butler personality: Sir, dry ironic humour, EN default / PT understood' },
    { date: '2026-12-21', title: 'Spoken "Bom dia, Jarvis" morning briefing ritual' },
    { date: '2026-12-21', title: '"System check" startup checklist beside the humanoid' },
    { date: '2026-12-21', title: 'Agent nodes view ("split up") with 24h scheduled-jobs timeline' },
    { date: '2026-12-21', title: 'Voice research reports as HUD blocks ("Jarvis, research X")' },
    { date: '2026-12-21', title: 'Formal senhor/sir persona toggle and dry personality beats' },
    { date: '2026-12-21', title: 'Vault briefing template (Memory/briefing.md) for inbox and commitments' }
  ];

  const api = { CHANGELOG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisChangelog = api;
})(typeof window !== 'undefined' ? window : globalThis);
