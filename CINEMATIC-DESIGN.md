# Cinematic design — review and refinement (draft PR #22)

Base: PR #18, v0.48.0, reviewed head ac245d0112e6cae7617847ee0f7788b122ad2a3d. This is a stacked draft, not another production release. The user expanded the scope to the whole visual system. No commits to Claude's branch and no merge without authorization.

## Review and decisions

- Keep the existing conversation, real-data scenes, animation engines, low-power and processor fallbacks, source attribution and recording privacy. No change to memory, agent execution, permissions, spending, voice models or integrations.
- Apply a shared graphite, ice and restrained gold visual system to home, chat, navigation, panels, Health, News, Memory, Legacy, company, settings and cinematic scenes. CSS only; no extra animated layer, new remote image source or replacement for the existing agents' identities.
- Fix scene transition classes remaining after a fast back/close, and gate scheduled captions to the speaking state. Timed captions for non-streaming voices remain an approximation, not phoneme or word timing. The new Interrupt button delegates to existing voice stop/cancel functions and keeps the scene open. Prevent superseded news failure from opening a panel.
- Stop the presence loop and its audio analyser immediately when the canvas is hidden. Fall back on graphics initialization failure. Serialize local figure replacement/removal in the renderer; discard superseded image reads, report actual removal failures, and use the same size and PNG-header validation for imports and reads.
- The owner authorized the private original figure preview. The image, its reference, depth and particle masks are private user assets: never include any of them in the repository. The public code still reads only the user's locally selected three-panel PNG. The look is a 2.5D animated image, not a fully modeled 3D head. No user data used in tests.

## Validation

Baseline: 220 tests passing. New regression tests cover style inclusion, PNG bounds, scene transitions, interrupt and caption timer. Mac live test and independent Claude/Senior Dev review are required before merge. This environment has no runnable Chromium installation, so the layout has not been visually verified in Electron. No claim of live Mac performance, exact lip-sync or full regression UI testing.
