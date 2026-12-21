// Jarvis changelog: real shipped improvements only, newest first.
// The morning briefing counts these honestly ("N improvements since
// yesterday") — never invent entries here. Add one line per shipped
// improvement, dated the day it landed, in the same commit as the work.
// Works in renderer and Node (tests).
(function (global) {
  'use strict';

  const CHANGELOG = [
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
