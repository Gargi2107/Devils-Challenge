# Development Steps

This file records the development of The Devil's Challenge. The newest dated entries describe the current behavior. The original release notes follow them for reference.

## 2026-12-01 — Separate player saves

- Each signed-in username has its own browser progress and active round. The old shared save is left unassigned.

## 2026-12-01 — Elimination navigation

- The elimination screen returns to the homepage, where players can start a fresh game.
- Arena music stops on elimination. The elimination sound plays on its own.

## 2026-12-01 — Game wording

- Changed the greeting to Welcome and renamed player-facing campaign labels to match the challenge.

## 2026-12-01 — Opening dialogue panel

- Grouped the narration and controls in a single responsive panel, retaining the player's left alignment and the Host's right alignment.

## 2026-12-01 — Opening dialogue layout

- Removed the visible opening title. Narration stays centered, while the player's lines enter from the left and the Host's enter from the right.

## 2026-12-01 — Reward cap and project layout

- Rounds 1–7 award 2 PIECES for a full clear, 1 PIECE if the player clears at least one stage and skips another, and 0 if every stage is skipped. Replays and the finale award no PIECES.
- Moved the browser app, puzzle engine, styles, service worker, artwork, audio and engine tests into `client/`. Moved the HTTP server and authentication into `server/`. Both directories use the root `package.json`.
- The server serves client assets at the existing URLs. Launch from the project root with `$env:PORT=4001; npm.cmd start`. Run the engine suite with `npm.cmd test`.
- Verified full, partial, and zero rewards, and checked that the new server layout serves the client assets and accepts registrations. The existing suite passes 10 of 11 tests. Its remaining assertion expects the old zero-reward rule for a partial clear.

## 2026-12-01 — Catch-up since the first release

- Added username/password registration, sign-in, and sign-out. Passwords are hashed and accounts and sessions are held in server memory. Campaign progress still belongs to the browser.
- Added a volume slider and mute control in the bottom-right corner. Entry, dashboard, gameplay, and victory have separate music. Stage clears and successful round finishes use separate audio cues.
- Streamlined the rules dialog and turned off browser autocomplete on typed puzzle answers. The Secret Room now reads its clues clockwise from the clock, yielding `1437`.
- Rebuilt the Final Game around single-digit cards. It starts with a free, skippable 6-card practice grid and continues with scored 8-, 9-, and 12-card grids. A 5-second reveal costs 2 PIECES during scored play. The victory screen offers Replay to return to the homepage.
- Added a themed prompt after refreshing mid-round. Continuing resumes the active stage, while leaving applies the normal PIECE cost. Refreshing does not extend a memory preview.
- Replaced the opening briefing with **The Call from Tomorrow**, a full-screen scene between the player and the masked Host. Dialogue advances one line at a time, with an option to skip.

## First playable release

1. Read the complete product brief and extracted the non-negotiable requirements: a cohesive eight-round campaign, independent game engine, PIECES economy, hints, scoring, achievements, responsive design, guest persistence and PWA support.
2. Inspected the repository and confirmed it was empty, with no existing framework, dependencies or working code to preserve.
3. Chose a dependency-light modular web architecture so the game can run immediately: `engine.mjs` contains reusable rules and state transitions, while `app.mjs` owns rendering and browser interaction.
4. Built the central engine with campaign metadata, new-game state, safe/idempotent piece transactions, hint spending, configurable scoring, round unlocking, achievement awards, deterministic generators and save/restore helpers.
5. Created the cinematic design system in `styles.css` using the requested dark, gold and red palette, responsive campaign cards, mobile-first game controls and reduced-motion support.
6. Implemented the landing screen, saved-game continuation, campaign dashboard, progress statistics, locked/unlocked round states, round introductions and results screens.
7. Implemented eight distinct playable mechanics: generated sequences, numerical codes, timed memory recall, testimony deduction, an eight-move grid path strategy, resource auction decisions, interactive room investigation and a multi-discipline finale.
8. Connected all rounds to shared timing, scoring, piece rewards, paid hints, achievements and automatic browser persistence.
9. Added installable PWA support through `manifest.webmanifest`, `sw.js` and the application icon, including offline caching of the core game files.
10. Added deterministic automated tests for validation-sensitive engine behavior: scoring, piece transactions, hint costs, progression locks, generator repeatability and save/restore.
11. Ran all automated tests and JavaScript syntax checks, then started the local server and confirmed HTTP 200 responses for the game and PWA manifest. An interactive visual browser pass was attempted, but the browser access host was unavailable in this environment; this limitation is reported in the delivery summary.

## Verification performed

- `node --test tests/*.test.mjs` — 7 tests passed, 0 failed.
- `node --check app.mjs`, `engine.mjs` and `server.mjs` — all parsed successfully.
- Local server smoke check — `/` and `/manifest.webmanifest` both returned HTTP 200, and the expected page title was present.
- Visual browser QA — not completed because the browser access host was unavailable.

## Local server troubleshooting

- The server accepts a custom port through the `PORT` environment variable.
- When the requested port is occupied, it now prints a short explanation and the exact PowerShell command for running on port 3001 instead of emitting an unhandled error stack.

## Gameplay refinement pass

1. Added explicit Easy, Moderate and Hard progression across the three-stage challenges.
2. Added a one-piece penalty for leaving an active challenge and a three-piece penalty for skipping an unanswered stage; both are recorded in transaction history.
3. Changed purchased hints from temporary notifications to persistent in-game panels that remain visible throughout their stage.
4. Rebuilt Memory Vault around seven numeric cards: players memorize the ranks, then identify the strongest five-card poker hand available using the instructions shown before play.
5. Increased Memory Vault difficulty by shortening the viewing window from seven to six to five seconds and progressing from three of a kind to full house to four of a kind.
6. Bumped the offline cache version so installed PWA copies receive the updated gameplay files.

## Gameplay refinement pass 2

1. Rebalanced penalties: skipping one unanswered stage now costs 1 PIECE, while abandoning the complete challenge costs 3 PIECES.
2. Simplified Memory Vault into a missing-number recall game with close distractors: one-digit numbers in Stage 1, two-digit numbers in Stage 2 and three-digit numbers in Stage 3.
3. Replaced the simple beacon path with Territory Matrix, where the player must select five numeric cells, use every row and column exactly once, and reach an exact target total.

## Gameplay refinement pass 3

1. Marked completed-round replays as free practice sessions. Hints, stage skips and abandoning a replay no longer deduct PIECES or create debit transactions.
2. Replaced The Auction with Resource Gambit, a constrained allocation problem using nine temporary energy units across three systems with different efficiency curves and penalties.
3. Required players to allocate the full budget and generate at least 15 intelligence, making the round test resource management without consuming campaign currency.

## Finale redesign

1. Replaced the former mixed-question finale with a four-stage positional memory grid.
2. Each stage reveals numbered cards temporarily, flips them into alphabetic labels, then presents a target sum that can be formed by exactly one pair.
3. Increased difficulty across the finale from 12 to 16, 20 and 25 cards while reducing memorization time from 9 to 8, 7 and 6 seconds.
4. Added two-card selection, order-independent answer validation, persistent stage hints and unique-pair verification.

## Elimination rule

1. Added a central engine rule that considers a campaign eliminated when its PIECE balance reaches exactly zero.
2. Applied the rule immediately after every paid hint, stage skip and challenge abandonment; free replay actions cannot trigger it.
3. Added a dedicated campaign-terminated screen explaining the rule and requiring a full restart with five PIECES, cleared scores, locked progression and reset achievements.
4. Added automatic recovery for a zero-balance campaign restored from browser storage, preventing the dashboard or a challenge from continuing in an invalid state.
5. Changed new and restarted campaigns to begin with exactly 1 PIECE, increasing the consequence of the first paid action.
6. Added a 1-PIECE penalty for every incorrect submitted answer across standard questions, Territory Matrix, Resource Gambit and the finale; spending the final PIECE triggers immediate elimination. Replay mistakes remain free.
7. Split challenge exits into two actions: leaving costs 1 PIECE and preserves current progression, while skipping costs 3 PIECES, records the round as skipped and unlocks the next challenge without granting score, reward or achievements.
8. Removed score calculation and score storage from the engine, dashboard and results. PIECES are now the only calculated economy; time and mistakes remain informational.
9. Hid the skip-stage action in all single-stage challenges while retaining skip-challenge and leave-challenge controls.
10. Made the Final Game mandatory by hiding both skip-stage and skip-challenge controls throughout Round 8; leaving and resuming remain available.
11. Removed the round PIECE reward whenever one or more stages were skipped. The round still completes and unlocks progression, but the results screen explicitly reports zero PIECES earned. Whole-challenge skips continue to grant no reward.
12. Simplified replay presentation by removing repeated free-price labels from every action and replacing them with one muted practice note.
13. Added a browser-history guard for active challenges. Pressing Back now invokes the normal leave action and its 1-PIECE cost, while normal completion, skip and on-screen leave clean up the temporary history entry.
14. Replaced browser prompts with cinematic in-game dialogs for player-name entry, campaign reset and every paid hint, stage skip, challenge skip or challenge exit.
15. Added user-controlled Web Audio ambience and synthesized cues for selection, success, wrong answers, danger and victory without external media dependencies.
16. Added animated chamber effects, danger-state styling, a dedicated elimination verdict and a celebratory campaign-completion screen after the final round.
17. Integrated the three supplied MP3 tracks with automatic looping and crossfades: high-stakes music outside rounds, dark cinematic music for Rounds 1–7 and the epic theme for Round 8. Added the files to offline caching and retained synthesized short effects.
18. Integrated the supplied dark cinematic elimination effect as a one-shot sting that ducks the current background music when the campaign ends.
19. Replaced the remaining native How to Play alert with the cinematic in-game dialog so every prompt now matches the game interface.
20. Replaced plain incorrect-answer notifications with a cinematic danger panel containing a failure heading, guidance and explicit PIECE-loss messaging, plus a brief red chamber pulse.
21. Added a mandatory reality-show-style campaign briefing after player registration, introducing the eight chambers, one-PIECE survival rule, elimination stakes and final objective before the dashboard opens.
22. Rewrote the briefing and victory copy with a darker horror tone, treating PIECES as the player's life and explicitly warning that reaching zero means death within the game's fiction.

## Architecture notes

- UI code never directly determines campaign rewards or round unlocks; those rules live in `engine.mjs`.
- Guest persistence is isolated behind `saveGame` and `loadGame`, allowing a later Supabase adapter without rewriting round interfaces.
- Rounds use a shared lifecycle (`begin`, `advance`, `finish`) but render purpose-built mechanics rather than a generic quiz card.
- The first release deliberately avoids authentication, AI contestants and multiplayer, as required by the brief.
