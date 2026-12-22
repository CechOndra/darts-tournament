# Local scoring and replays

Use Chrome or Edge on the laptop connected to the cameras. Open the scorer and Stage in separate windows of the same browser profile at the same origin. Keep the scorer visible on the laptop and put Stage on the projector. A background or sleeping scorer can slow capture. Use localhost or HTTPS and allow local network and camera access when prompted.

## Before the match

1. Open AutoDarts Desktop with your usual configured board. Leave the board empty and its light on. The integration uses the local manager at http://127.0.0.1:3180 and never asks for AutoDarts credentials. Desktop may still require its normal setup or sign-in.
2. Run `npm run dev -- --host 127.0.0.1` and open `http://127.0.0.1:5173/#/scorer` using the port printed by Vite. Unlock with the Darts Go scorer PIN. A local app can still use the configured Supabase project. For a rehearsal use a separate test tournament.
3. Choose **AutoDarts → Test** and **Start detection** if stopped. Wait for **Ready**. Throw a visit and compare the reported segments to the actual darts. Pull all darts and wait for Ready again. Test mode never dispatches throws.
4. Choose **Auto** on one scorer only. Scoring begins during active match play. Leave the other laptop in **Manual**. Remote games, the free-for-all scorer, bull-off and the warm-up panel keep their own controls. Modes reset on refresh or lock.
5. The local feed uses the Board Manager state socket and periodic HTTP reconciliation. It counts new positions in the physical visit. Always clear the board before changing modes or after a reconnect. Never run two scoring tabs for one board.

## Corrections

Choose **Manual**, use **Undo** back to the error, then enter the correct darts on the normal keypad. If the detector misses a dart completely, enter the missing dart or miss manually. Finish the visit before switching back. A fourth dart from a power card may need manual entry. Undo remains available after checkout until the match is finalized. Correction updates Darts Go only.

If the board stays in takeout, clear it completely, stop and restart detection, then wait for Ready. Check the last visit before resuming after any interruption. Switching to Manual leaves Desktop detection running. **Stop detection** stops it for other AutoDarts users too.

## Highlights

In **Replays**, choose a board angle with detection running, a separate player webcam, or both. The board picture comes from Desktop's local MJPEG preview. Never pick one of the three scoring cameras as a player camera. On a manual board, leave the board angle off and use only a webcam.

**Start buffer** records silent 720p WebM locally. **Save last 20s** saves up to about 20 seconds, starting at a keyframe. **Replay now** also plays it on the local Stage. Automatic saves for checkouts and 180s wait 3.5 seconds for reactions. Keep the scorer open and recording through that delay. Use **Play on Stage** for saved clips. Click the replay or press Escape to return early.

Saved clips are grouped by tournament in IndexedDB. Download important clips before clearing site data, changing origins or running low on disk. Delete unwanted clips locally. No video is sent to Supabase or guest phones. Inform people before recording them.

## Two boards

### Rehearse locally

Run `npm run rehearsal` and open [the two-board rehearsal](http://127.0.0.1:5186/scripts/rehearsal.html). Click **Start a new rehearsal**. Use the same browser profile for all four links. Both scorers use PIN **2468**. Each new rehearsal gets a new ID with two live 301 semifinals. It uses local browser storage only. Refreshing the rehearsal page restores the latest set of links.

1. Open Board 1 scorer and Stage in separate windows. Choose **AutoDarts ? Test ? Start detection** with the board empty. Verify the actual segments, then clear the board. Test does not change scores.
2. Select **Replays ? Find player cameras**, choose the Eternico, then select an AutoDarts angle. Choose **Start buffer** and close the dialog. After 20 seconds use **Replay now**. Only Stage 1 should change. Use Escape on Stage to end playback early.
3. Switch Board 1 to Auto and open the Board 2 scorer in Manual. Enter different scores on each. Try Undo on one side and check that the other board is unchanged. Check both boards in the guest view.
4. For a deterministic clip test use a fresh rehearsal in Manual. Start a buffer and allow it to warm up. Score T20 three times. Wait four seconds, enter three misses for the opponent, then T20, T11, D14. Check **Replays** after four more seconds. Expect a 180 clip and a checkout clip. Download a WebM and check its playback.
5. Finish both matches and confirm both results using the end-of-match buttons. Board 1 offers the final. Stop the recording and AutoDarts detection when finished.

### Run two laptops

In a regular tournament with both boards idle, choose **Admin ? Live ? Screens & Guest Link ? Enable two boards**. Use the board-specific scorer and Stage links. For a second laptop running its own local build, replace only the origin with that laptop's localhost origin and retain the whole hash including the tournament ID and board number. Both must use the same build and Supabase project or the same LAN relay. Rehearsal mode cannot sync across laptops.

Use one unlocked scorer per board. Board 1 can use automatic scoring. Board 2 can stay in Manual with just a player camera. Admin can pause or restart either match under Live Operations. Guests switch boards on the live page. Both matches share standings and the playoff bracket. A team stays reserved until its previous result is confirmed. Board 1 has priority when only one match is available and both boards are idle.

Two-board mode waits for storage confirmation before publishing a score and retries version conflicts from the other board. On Supabase this writes one tournament snapshot per action, so connection speed and snapshot size matter. No video passes through Supabase. Use a test tournament and check database usage and latency before a live event. All devices need this version. Existing one-board tournaments remain in single-board mode unless enabled by the host.

## Measuring accuracy

Test with recording enabled and normal venue lighting. Independently note the actual segments in order and compare them with Test mode, including misses, bounces, doubles, bulls, tight groups and takeouts. Count absent, duplicate and wrong detections separately. A short successful visit cannot establish 99% accuracy. Compare detection with and without recording under similar conditions before relying on automation.
