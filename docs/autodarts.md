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

Each tournament currently has one live match. For simultaneous games, create two separate matches or tournament records. Pin each laptop to its own record with `/#/scorer?t=ID` and `/#/stage?t=ID`. Do not point both scorers at the same active tournament. Shared standings for two concurrent matches in one bracket are not supported.

## Measuring accuracy

Test with recording enabled and normal venue lighting. Independently note the actual segments in order and compare them with Test mode, including misses, bounces, doubles, bulls, tight groups and takeouts. Count absent, duplicate and wrong detections separately. A short successful visit cannot establish 99% accuracy. Compare detection with and without recording under similar conditions before relying on automation.
