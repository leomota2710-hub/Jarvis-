// Jarvis changelog: real shipped improvements only, newest first.
// The morning briefing counts these honestly ("N improvements since
// yesterday") — never invent entries here. Add one line per shipped
// improvement, dated the day it landed, in the same commit as the work.
// Works in renderer and Node (tests).
(function (global) {
  'use strict';

  const CHANGELOG = [
    { date: '2026-12-25', title: 'v0.45.0 Video editor: a recording from the phone and a ready script become a finished vertical video on this Mac: pauses, hesitations and first tries cut, captions word by word, fixed title, texts and sourced quotations on screen, B-roll and music, a cover, the list of sources and steps for CapCut. The original is never changed and nothing is posted.' },
    { date: '2026-12-25', title: 'v0.43.0 Cinematic: the news you ask for opens on a holographic Earth that follows the voice, and a story becomes a report with images, checked figures and sources; Lock In, a focus session with music on Spotify and a summary at the end; a recording mode that keeps personal data off camera; and called by name: say Jarvis, talk, change his voice, and the conversation closes by itself.' },
    { date: '2026-12-25', title: 'v0.42.1 Orders by voice: an agent starts by itself only on what you said; a different agent, task or number waits for your yes.' },
    { date: '2026-12-25', title: 'v0.42.0 Fewer questions: inside the monthly ceiling JARVIS chats, researches, talks and orders agents without asking; all of it counts toward the ceiling, and above it he asks.' },
    { date: '2026-12-25', title: 'v0.41.0 One version with everything: the new look, the v0.38.2 protections, requests in your own words, speaking over JARVIS, and agents that remember their last delivery.' },
    { date: '2026-12-24', title: 'v0.40.1 A new look: blue palette with gold kept for JARVIS, one typeface; a black home in space and a wake-up scene once a day; Health with rings, day curves, sleep stages and heart-rate zones; Legacy draws every goal as a peak whose route is its steps.' },
    { date: '2026-12-25', title: 'v0.38.2 candidate: explicit agent approvals, spending controls, emergency pause, encrypted safety copies and local diagnostics; review pending.' },
    { date: '2026-12-24', title: 'v0.39.0 Natural conversation: requests understood in your own words, typos included; an order that was not plain waits for your yes with its estimated cost; speak over a reply and JARVIS stops, answers and goes back to it.' },
    { date: '2026-12-24', title: 'v0.38.1 Deliveries in plain sight: a Deliveries page in the main menu with a counter, a notice on every screen until the result is opened, and clear reasons when a mission fails.' },
    { date: '2026-12-24', title: 'v0.38.0 The company: six directors lead 21 specialists under JARVIS; every one takes orders from the chat; shared company card, monthly ceiling, mission queue, and a new Agents area drawn as a building.' },
    { date: '2026-12-24', title: 'v0.37.0 Personal briefing: an opening line for the hour, important Gmail (read-only, off until connected), weekly training, projects, agents and a closing line; projects and training known in every conversation.' },
    { date: '2026-12-24', title: 'v0.36.0 Daily briefing and reminders: reminders, calendar, weather, goals, Garmin and news in one live report, on "good morning" or the first use of the day; saved reminders that ring on the Mac.' },
    { date: '2026-12-24', title: 'v0.35.0 Claude in command: one goal split among the agents, real web search for some, each deliverable checked, final report, spending limit; eight more agents in the War Room.' },
    { date: '2026-12-24', title: 'v0.34.0 Voice that acts: live voice opens panels, reads real headlines, researches and reports results; news stories explained before the link; English unless Portuguese is requested; female voices; voice cost metered.' },
    { date: '2026-12-24', title: 'v0.33.1 Fixes: daily memory backup and export; every vault note read; classic voice moved off retiring models; Claude replies, prices and Haiku 5.5; your own name.' },
    { date: '2026-12-23', title: 'v0.33.0 Unified: complete source; Claude 5.6 migration; local-only personal profile; no parallel installer chain.' },
    { date: '2026-12-23', title: 'v0.32.0 War Room: local agent identities, job states, approved handoffs and cost overview.' },
    { date: '2026-12-23', title: 'v0.31.0 Observatory: Garmin charts, news globe, interactive memory atlas.' },
    { date: '2026-12-23', title: 'v0.30.0 Agent Core: supervised local text jobs and human review.' },
    { date: '2026-12-23', title: 'v0.29.2 Strategos: user-defined goals, milestones and priorities.' },
    { date: '2026-12-23', title: 'v0.29.1 Reflection: local daily review with approved memory promotion.' },
    { date: '2026-12-23', title: 'v0.29.0 Mnemosyne: SQLite memory store with review and bounded retrieval.' },
    { date: '2026-12-23', title: 'v0.28.5 Atlas: memory map and illustrative expedition and triathlon tracking.' },
    { date: '2026-12-23', title: 'v0.28.4 Sovereign: voice profile, migration and classic fallback.' },
    { date: '2026-12-23', title: 'v0.28.3 Voice Link: activation, playback and speech fallback.' },
    { date: '2026-12-23', title: 'v0.28.2 Ascension: neural sculpture and adaptive graphics.' },
    { date: '2026-12-23', title: 'v0.28.1 Neural Sculpture: memory onboarding and animated filaments.' },
    { date: '2026-12-22', title: 'v0.28.0 Neural Void: adaptive core and local goals.' },
    { date: '2026-12-22', title: 'v0.27.0 Event Horizon + Core Stability: single-instance, encrypted credentials, adaptive graphics and pinned memory destination.' },
    { date: '2026-12-22', title: 'Jarvis → Muse bridge (v0.26.0): supervised vault handoffs and synchronization.' },
    { date: '2026-12-22', title: 'Agent dispatch + BBC/CNN/Fox news (v0.25.0): approved task delegation and news feeds.' },
    { date: '2026-12-22', title: 'Answer like Jarvis (v0.24.2): concise responses and contextual retrieval.' },
    { date: '2026-12-22', title: 'Boot hotfix (v0.24.1): scoutTask initialized before rail rendering.' },
    { date: '2026-12-22', title: 'Eyes + research + power (v0.24.0): gated screenshot and research tools.' },
    { date: '2026-12-22', title: 'Cinematic hero + intent understanding (v0.23.0): navigation and validated intent parsing.' },
    { date: '2026-12-22', title: 'Safe hands + Training agent + on-screen timers (v0.22.0): allowlisted actions and coach-plan context.' },
    { date: '2026-12-22', title: 'v0.21.0 Garmin live graphics: live data parsing and honest empty states.' },
    { date: '2026-12-22', title: 'Gargantua reference black hole (v0.20.0): adaptive procedural animation.' },
    { date: '2026-12-22', title: 'Event Horizon black hole (v0.19.0): lightweight animated horizon.' },
    { date: '2026-12-22', title: 'Actually smart + ancient black hole (v0.18.0): bounded context and cheap-first routing.' },
    { date: '2026-12-21', title: 'Black hole + clean shot + real charts (v0.17.0): restrained chat layout and charts.' },
    { date: '2026-12-21', title: 'Living orb (v0.16.0): responsive adaptive particle motion.' },
    { date: '2026-12-21', title: 'Clean front end + right rail (v0.15.0): panels and real weather/news.' },
    { date: '2026-12-21', title: 'Morning identity + verdict ritual (v0.14.0): local session and briefing verdict.' },
    { date: '2026-12-21', title: 'Clean remake from zero (v0.13.0): chat and memory status.' },
    { date: '2026-12-21', title: 'Light mountain-god design (v0.12.0): lightweight static background.' },
    { date: '2026-12-21', title: 'Mountain-temple scene (v0.11.0): procedural visual identity.' },
    { date: '2026-12-21', title: 'Fetch binding hotfix (v0.10.1): correct receiver binding.' },
    { date: '2026-12-21', title: 'Second brain vault upgrade + HUD (v0.10.0): private note templates and capture.' },
    { date: '2026-12-21', title: 'Floating mini mode + avatar colours + connections (v0.9.0): local controls.' },
    { date: '2026-12-21', title: 'Motion design for showcase: adaptive animation and captions.' },
    { date: '2026-12-21', title: 'Agent Office + team missions: planned task collaboration.' },
    { date: '2026-12-21', title: 'Council: structured simulation with explicit caveats.' },
    { date: '2026-12-21', title: 'Optional local voice provider: tested reachability and fallback.' },
    { date: '2026-12-21', title: 'Hands / computer-control mode: allowlisted capabilities and unavailable modes.' },
    { date: '2026-12-21', title: 'Wake cue: configurable startup ambience.' },
    { date: '2026-12-21', title: 'Great-men personality layer: verified quotes and attribution.' },
    { date: '2026-12-21', title: 'Watchtower operation view: vault-based status and approvals.' },
    { date: '2026-12-21', title: 'Reply-language selector and sensitive-turn handling.' },
    { date: '2026-12-21', title: 'Showcase/cinematic mode: recording layout and redacted captions.' },
    { date: '2026-12-21', title: 'Advanced personality: configurable traits.' },
    { date: '2026-12-21', title: 'Real-time interruptible voice: WebRTC and classic fallback.' },
    { date: '2026-12-21', title: 'Centralised British butler personality: tone and language handling.' },
    { date: '2026-12-21', title: 'Spoken morning briefing ritual.' },
    { date: '2026-12-21', title: 'System check: local diagnostic checklist.' },
    { date: '2026-12-21', title: 'Agent nodes view: configured schedule timeline.' },
    { date: '2026-12-21', title: 'Voice research reports: structured display.' },
    { date: '2026-12-21', title: 'Formal persona toggle.' },
    { date: '2026-12-21', title: 'Vault briefing template.' }
  ];

  const api = { CHANGELOG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisChangelog = api;
})(typeof window !== 'undefined' ? window : globalThis);
