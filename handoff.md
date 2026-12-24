# Darts Go replay handoff for Claude

Start with **slow-motion playback** on the scorer and Stage. It's the smallest independently testable improvement and works with existing clips. The order below is a recommendation. The owner likes all five ideas and hasn't chosen a priority yet.

**Update, 23 December 2026.** Slow motion, score overlays, opt-in instant replays and the highlight reel are implemented in the working tree and described in [the guide](docs/autodarts.md). Spectator highlights are built too: `highlights` in `supabase/schema.sql`, `HighlightApi` in `src/services/control`, `phoneVideo` in `replay.ts`, `useHighlights`, `GuestHighlights` and `SharedClips`. The owner chose Supabase storage, sharing by hand, open to anyone with the guest page, and 14 days that can be changed per clip. Logic lives in `src/services/replayPlayback.ts`, `replayMoment.ts` and `replayReel.ts`, and shared playback in `src/pages/stage/ReplayScreen.tsx`. Run Vitest from a folder path with a capital `C:`. A lowercase drive letter makes every test file fail to load.

**Later the same day.** Admin can set a board to start every game on Auto (`settings.table.autoBoard`, `src/pages/admin/AutoScoring.tsx`). The shared hook `src/pages/scorer/useAutoDarts.ts` scores matches, free-for-all and practice, and `src/services/boardTurn.ts` decides when a visit is complete. Last-dart trebles replay only on Auto. All of it was checked with a simulated board and webcam. Real AutoDarts and cameras are still to be tested: see section 10 of [the checklist](CHECKLIST.md).

AutoDarts also places bull-off darts (`bullTurn` in `boardTurn.ts`, `bullOrder` in `src/engine/bullOff.ts`). Dart zoom is done: `src/services/replayZoom.ts` maps board positions to the camera picture from four marks per angle, and `replay.ts` records a separate board crop. The next idea is spectator highlights. First the owner decides where the videos are stored and who can see them.

## Before editing

- The local branch is `feature/two-board-tournaments`. The last replay implementation commit at handoff was `f89addd`. The branch has not been merged or deployed.
- Run `git status --short --branch` and inspect existing diffs first. There is other work in progress, including changes to `src/pages/StagePage.tsx`, scoring, admin screens and untracked files. Preserve it. Stage only your changes. The Stage playback component lives in its own file.
- Read [the setup and test guide](docs/autodarts.md). Use the local rehearsal for development. The normal dev app can connect to a real Supabase project.
- Keep the Pop theme, manual scoring and Undo available. Scoring accuracy takes priority over video effects. A camera or playback failure must never block scoring.

## First task — slow motion

1. Add a playback speed choice in **Scorer → Replays**. Suggested options are 1× (default), 0.75× and 0.5×. Apply it to saved clip previews, **Replay now** and **Play on Stage**. Show the speed on Stage when slowed.
2. Set the video element's `playbackRate`. Pass the speed with the playback request. Keep the saved WebM and original download unchanged. Accept older clip messages without a rate and fall back to 1× for invalid values.
3. **Fix the Stage timeout as part of this task.** `StageReplay.tsx` currently closes after 30 seconds. A 20-second clip at half speed needs 40 seconds. Keep end, error, Escape and click-to-dismiss working. Allow for missing WebM duration metadata and retain a bounded fallback for stalled playback.
4. Verify a replacement replay starts from the beginning with its own speed, even when playing the same clip twice. Clean up the previous timer, object URL and event listeners. Preserve tournament and board isolation.
5. Add automated coverage for rate validation, legacy messages and timeout behavior. In rehearsal, play a full 20-second clip at 0.5× past the 30-second mark, then verify Stage returns to live scores. Check 1×, an early exit, a second clip and normal-speed downloads.

## Remaining ideas

| Feature | Suggested first version | What to verify |
| --- | --- | --- |
| Player and score overlays | Capture player, opponent, score and leg information at the highlight event. Show an optional overlay on playback. | The 3.5-second reaction delay can span a turn or leg change. Use the event snapshot, preserve older clips and avoid covering the inset. A single snapshot cannot represent every dart in a 20-second clip. |
| Automatic tournament reel | Build a chronological local playlist of 180s and checkouts. Let the host include manual saves, exclude clips and preview the result. Add single-file export as a separate step. | Avoid duplicate moments, handle deleted clips, and keep large exports away from live scoring. Clips on a second laptop need an explicit transfer or import step. |
| Dart-impact zoom | Prototype a short board-only zoom using a timestamped throw event and a safe center crop. Check whether Desktop exposes usable impact coordinates and how they map to each preview before attempting dart tracking. | Measure event delay against video. Respect the 180° rotation, inset bounds and different angles. A segment label alone cannot locate a dart tip. Keep the full view when uncertain. |
| Spectator highlights | Design an opt-in gallery of host-approved clips per match and tournament. Decide between venue-only access and hosted sharing with the owner before implementing uploads. | Establish consent, access controls, deletion, retention, storage and bandwidth costs. Keep automatic cloud uploads off. Guest phones cannot read the scorer's IndexedDB. |

## Code map and current behavior

| File | Responsibility |
| --- | --- |
| [ReplayControls.tsx](src/pages/scorer/ReplayControls.tsx) | Scorer dialog, camera preferences, clip previews and downloads, automatic save timers, manual saves and Stage messages. |
| [ReplaySettings.tsx](src/pages/scorer/ReplaySettings.tsx) | Layout picker, inset position and player focus controls. |
| [replay.ts](src/services/replay.ts) | Camera acquisition, live switching, rolling WebCodecs VP8 buffer, WebM muxing, IndexedDB and BroadcastChannel. |
| [replayLayout.ts](src/services/replayLayout.ts) and [tests](src/services/replayLayout.test.ts) | Canvas composition, five layouts, four inset corners and per-angle board rotation. |
| [StageReplay.tsx](src/pages/stage/StageReplay.tsx) | Stage receiver, video playback, title, dismissal and cleanup. |
| [BoardControls.tsx](src/pages/scorer/BoardControls.tsx) and [autodarts.ts](src/services/autodarts.ts) | Manual, Test and Auto modes, local Desktop events and visit tracking. |

The scorer records a silent 1280×720 composite at a target 25 fps. The rolling buffer retains roughly 20 seconds. Layout changes affect future frames only. Switching sources keeps the buffer alive. Existing clips contain one rendered view, so separate camera angles cannot be recovered later.

Saved clips stay in the scorer browser's IndexedDB. The local Stage receives clips over BroadcastChannel in the same browser profile and origin. Board 1 uses the tournament ID and Board 2 appends `:2`. No video goes through Supabase. Tournament state can still use Supabase in normal play.

## Hardware and defaults

- The owner has **one physical board**. AutoDarts Desktop manages three cameras. Consume its local MJPEG previews at `http://127.0.0.1:3180/api/streams/cams/{0,1,2}`. Leave the raw scoring cameras, calibration and detection alone during replay work.
- The observed slots were Camera 1 near 16, Camera 2 near 15 and Camera 3 above 20. Board 1 defaults to Camera 3 (index 2), rotated 180°. Defaults and rotation follow camera slots in this browser. Check the preview after reconnecting. Angle names are session-only.
- The separate Eternico tripod webcam faces the player. Close other webcam test tabs if it is busy. Manual focus on this hardware remains unverified. The scorer checks reported focus settings and handles delayed or ignored changes.
- Board 2 is planned as manual with an optional player webcam on another laptop. Its board view defaults to Off. The host can reserve playoffs, semifinals onward or just the final for Board 1. Physical two-board testing is deferred.

## Run and verify

From the repository root in PowerShell, use the existing rehearsal server if already running. Otherwise start it with:

```powershell
npm.cmd run rehearsal
```

Open [local rehearsal](http://127.0.0.1:5186/scripts/rehearsal.html) in Chrome or Edge. Choose **Start one-board test**, then open Scorer and Stage in separate windows of the same profile. The rehearsal PIN is **2468**. Keep the scorer visible. Use simulated media for browser automation if the physical webcam is busy. For player-only testing, set the board angle to Off.

In **Replays**, select the sources and **Start buffer**. After 20 seconds try **Replay now**. For automatic clips in a fresh manual 301 game, enter T20 three times, wait four seconds, enter three opponent misses, then T20, T11, D14. Wait four seconds and check for both the 180 and checkout. Also test Undo during the reaction delay.

```powershell
npm.cmd test -- --pool=threads --maxWorkers=3
npm.cmd run build
git diff --check
```

At handoff the working tree passed the build and 223 tests across 27 files, including other local work. Live board rotation was visually checked. Browser tests covered switching, saved video and Stage playback with simulated media. These checks do not establish tournament reliability.

**Still pending** — verify the physical Eternico focus control, compare actual dart segments with and without recording, run a 1–2 hour recording and scoring session, and rehearse a full tournament. The owner wants 99%+ detection accuracy. It has not been established. Log missed, duplicate and incorrect darts separately. Save two-laptop testing for when the equipment is available.
