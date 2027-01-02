# Local scoring and replays

Use Chrome or Edge on the laptop connected to the cameras. Open the scorer and Stage in separate windows of the same browser profile at the same origin. Keep the scorer visible on the laptop and put Stage on the projector. A background or sleeping scorer can slow capture. Use localhost or HTTPS and allow local network and camera access when prompted.

## Before the match

1. Open AutoDarts Desktop with your usual configured board. Leave the board empty and its light on. The integration uses the local manager at http://127.0.0.1:3180 and never asks for AutoDarts credentials. Desktop may still require its normal setup or sign-in.
2. Run `npm run dev -- --host 127.0.0.1` and open `http://127.0.0.1:5173/#/scorer` using the port printed by Vite. Unlock with the Darts Go scorer PIN. A local app can still use the configured Supabase project. For a rehearsal use a separate test tournament.
3. Choose **AutoDarts → Test** and **Start detection** if stopped. Wait for **Ready**. Throw a visit and compare the reported segments to the actual darts. Pull all darts and wait for Ready again. Test mode never dispatches throws.
4. Choose **Auto** on one scorer only. Scoring begins during active match play. Leave the other laptop in **Manual**. Remote games keep their own controls. Without the Admin setting below, a scorer starts on Manual.
5. The local feed uses the Board Manager state socket and periodic HTTP reconciliation. It counts new positions in the physical visit. Always clear the board before changing modes or after a reconnect. Never run two scoring tabs for one board.

### This laptop on localhost, everyone else on the live site

Scorer, cameras, replays and Stage run on this laptop. Scores go through Supabase, so phones, tablets and a second scorer can use the live site. Use **Stage** and **Scorer** buttons in this laptop's Admin to open them here. QR codes and copied links point to the live site, because other devices cannot open this laptop's localhost. All devices must run the same version: publish this one before the event. Scoring needs internet access.

### Set it once in Admin

Open the event on the laptop with AutoDarts and go to **Admin > Live > Screens & Guest Link** (for a free-for-all, **Screens** on its admin page).

1. Under **Automatic scoring (AutoDarts)** choose **Every game starts on automatic**, or the board with two boards enabled. Every game then starts on Auto, and the scorer switches detection on if it is off. Changing this in Admin applies to all open scorers.
2. Choose **Set up replay cameras on this laptop**, pick the cameras, **Start buffer**, and tick **Start these cameras by themselves**. Scorer windows in this browser start recording when they open and try again every 15 seconds after a camera drops out. **Stop buffer** keeps it off until the page is reloaded.

**Manual this game** on the scorer turns Auto off for the current game only, also after a refresh. The next match, or **Play again** in a free-for-all, starts on Auto again. New events and practice on this laptop begin with the last choice made in Admin. One tab scores the board at a time. A second one shows **Another tab is scoring** and takes over when the first closes.

Auto works in matches, free-for-all, the scorer's keypad practice, and the drills and bot matches under **Admin > Practice**. Use the **AutoDarts** button there. Highlights and replays work in matches and free-for-all, not in practice. Remote games stay manual.

### Bull-off

On Auto, AutoDarts also places the bull-off darts. The closest dart starts, measured from the position AutoDarts reports, and both in the inner bull throw again. For a match, set the first-throw rule to **Closest to bull**. For a free-for-all, set **Throwing order** to **Bull-off**: everyone throws one dart, and the distances decide the whole order.

Throw in the order the scorer shows. AutoDarts follows three darts at a time, so with more players take the darts out when it says **Clear board**, then carry on. The drawing keeps the earlier darts. You can also take each dart out straight away. A bouncer or a dart without a position is not counted: clear the board and throw again, or tap where it landed. **Undo** removes the last dart until the order is decided. After that, change the order by hand before the first scoring dart.

## Corrections

Choose **Manual**, use **Undo** back to the error, then enter the correct darts on the normal keypad. If the detector misses a dart completely, enter the missing dart or miss manually. Finish the visit before switching back. A fourth dart from a power card may need manual entry. Undo remains available after checkout until the match is finalized. Correction updates Darts Go only.

If the board stays in takeout, clear it completely, press **Restart board** in the AutoDarts bar (it stops detection and starts it again), then wait for Ready. Check the last visit before resuming after any interruption. Switching to Manual leaves Desktop detection running. **Stop detection** stops it for other AutoDarts users too.

## Free-for-all handicaps

On the setup page turn on **Handicaps** to give a player their own starting score or finish, for example 401 with double out while everyone else plays 301 with single out. Checkout suggestions, busts and the caller follow each player's own rule. Handicaps stay with the player when the order changes and on **Play again**. They are fixed once the game starts.

## Free-for-all: playing for places

**Each leg goes on until** on the setup page says how many players finish before a leg ends. With four or more players it is 3 unless you change it, with three it is only the winner. The first to finish wins the leg; players who are done show their place and are skipped.

On the scorer, **End leg** (or **End game**) stops it at any time after the first player has finished. When a leg or game has ended, **Play on for 2nd place** continues it for one more place. Between legs that button is there until the first dart of the next leg. The two undo each other. Everyone who finishes while playing for places gets the win song, which fades out after the next player's visit.

## Free-for-all on Stage

**Stage layout** is on the setup page and on the game's Admin page, where it can be changed at any time during the game.

- **Board in the middle** (default): players at both sides, the dartboard, this visit's darts and the checkout in the middle.
- **Spotlight**: the thrower large next to the board, everyone else below with the next thrower first.
- **Cards only**: one card per player, no board.

Numbered markers show this visit's darts. With AutoDarts on Auto they sit exactly where the darts landed. Darts typed on the keypad have a dashed edge and sit in the middle of the area that was hit, because their exact place is unknown. The first dart of each suggested checkout is lit in its own colour, the same as in the list below the board: single out blue, double out yellow, treble out pink. An area that two of them start on is split between the colours. A finished visit stays up for 3 seconds, or until the next dart.

## Dartboard on Stage for matches

Tournament and one-off matches (1v1 to 4v4) can use the same board. It is off by default. Switch it on in **Admin > Settings > Visibility > Stage: dartboard in the middle**, also during a match, or with **Dartboard on Stage** when setting up a one-off match (saved in presets).

Each side shows its score, players, averages and last visits, with the board, this visit's darts and the checkout between them. **Stage: visit history** hides the visits here too. The big score flash after a visit does not show in this layout, because it would cover the darts.

## Highlights

In **Replays**, choose a board angle with detection running, a separate player webcam, or both. The board picture comes from Desktop's local MJPEG preview. Never pick one of the three scoring cameras as a player camera. On a manual board, leave the board angle off and use only a webcam.

**Start buffer** records 720p WebM locally, silent unless you choose a microphone. **Save last 20s** saves up to about 20 seconds, starting at a keyframe. **Replay now** saves the same clip and plays its last seconds on the local Stage. Automatic saves wait 3.5 seconds for reactions. A checkout or a 180 is then saved again with 8 seconds of it, so its clip is about 25 seconds long. Keep the scorer open and recording through that delay. Use **Play on Stage** for saved clips. Click the replay or press Escape to return early.

Saved clips are grouped by tournament in IndexedDB. Download important clips before clearing site data, changing origins or running low on disk. Delete unwanted clips locally. No video is sent to Supabase or guest phones. Inform people before recording them.

**Also save visits of** adds visits of 140, 120, 100 or 80 points and more, for matches where 180s are rare. It is off until you choose a score, and is remembered in this browser. This only saves them; to also play them on Stage, see **Visits of** below. **Also save last-dart trebles** (on by default) keeps visits that end on T17 to T20, whatever they scored. A visit is only ever one clip: with 100 points or more (or the score you chose) it is named after the score and is part of the highlights. The others are named after the treble and stay out of the highlights unless you tick **In reel**. **Delete treble clips** clears those out in one go, for the open event in **Replays** or for all matches in Admin's match history. A clip takes about 8 to 10 MB on the laptop.

When a match or free-for-all ends, the scorer offers **Match highlights** under the board bar: **Watch**, **Play on Stage** or **Save as one video**. It holds up to 10 clips, checkouts first and then the highest visits, in the order they were thrown. Clips ticked **In reel** by hand are always in. The offer stays until the next match starts. Nothing is written to disk unless you save it, because the clips are already stored.

### Sound in saved clips

In **Replays** press **Find microphones**, allow access and pick one. The webcam's own microphone works. The level bar shows that it hears something, and the bar on the scorer says **REC with sound**. It is off until you choose one, and is remembered with the cameras.

- Saved clips, files in the clip folder and highlight videos then have sound. Clips saved without a microphone and the slow close-ups are silent in between.
- **Stage never plays it.** Clips shared with guests have no sound either.
- **Watch**, **Preview reel** and the clips in the list do play sound on the laptop. If its speakers are the ones in the room, everybody hears it.
- The microphone also picks up win songs, the caller and everything people say. Listen to a clip before you share the file, and tell people beforehand that sound is recorded.
- If the microphone drops out, clips are saved without sound and the scorer tries it again every 15 seconds.

### Clips of finished matches

In Admin's match history, a match with clips has a **Clips** line. Open it to watch, download or delete them, choose what is in the highlights, and watch or save the highlights as one video. Free-for-all games have it too. Clips only show in the browser and at the address (localhost or the live site) that recorded them.

### Clip folder

Clips live in the browser's own storage. In **Replays > Clip folder**, press **Choose folder** once (Chrome or Edge) and every saved clip is also copied there as a file, with its close-up. Clips already saved in the open event are copied at once.

```
Darts/
  2026-12-24 Christmas Cup/
    Semifinal - Tom vs Eva/
      20-41-07 Tom - 140.mp4
      20-46-52 Eva - Checkout 76.mp4
      Match highlights.mp4
    Tournament highlights.mp4
  2026-12-24 Marek vs Lucie/
    21-15-30 Marek - 180.mp4
```

A single match or a free-for-all has one folder. A name that is taken gets a number, so nothing is overwritten. Highlight videos go to the same place without asking where. After a restart the browser can want permission again: press **Allow clip folder** in the bar, and the clips saved meanwhile are copied. Deleting a clip in the app leaves its file.

### Instant replays, speed and overlay

**Replays > Instant replays on Stage** controls what Stage shows. The choices are remembered in this browser.

- **Play automatically after** is off until you turn it on. With the buffer running, a **180** or a **checkout** then plays on Stage 3.5 seconds after the dart is scored. Untick any of them to skip it. Undo during those 3.5 seconds cancels the replay.
- **Visits of** (80, 100, 120 or 140 or more) also plays big visits, the same way. It is off until you choose a score, and works without saving them. A meme for the same visit shows first and is then covered by the replay.
- **Last-dart trebles** are a quick extra: when AutoDarts scores a T17, T18, T19 or T20 as the last dart of a visit and no meme shows, Stage plays that dart in slow motion and then the reaction, about 8 seconds in all. It starts 2 seconds before AutoDarts reported the dart. Typed scores never trigger it, because the app cannot know when that dart landed. These are not saved.
- **Length** is 5, 10, 15 or 20 seconds, 10 by default, and includes the 3.5 seconds of reaction. Clips start on a keyframe, so they can run up to a second longer. It also applies to **Replay now**. The saved clip always keeps the whole buffer.
- **Playback speed** (1×, 0.75×, 0.5×) applies to Stage and to previews. Downloads stay at normal speed, with the close-up in slow motion.
- **Zoom in on the last dart** shows the dart landing close up in slow motion. It follows a 180 or checkout replay, and opens a last-dart treble. It needs AutoDarts on Auto and the setup below. Saved clips and the reel include it, on Stage and as files. **Download** and **Export as one file** draw it into the video, which takes a few seconds. **Replay now** ends with it when the last dart is within the replayed seconds.
- **Show player and score** adds a bar below the picture with the score at the moment of the highlight. Older clips show their title instead.

A replay covers the live score on Stage until it ends. Scoring continues underneath. Click Stage or press Escape there to end it early.

### Set up the dart zoom

Do this once for each board angle you record. With the buffer running, open **Replays** and choose **Set up dart zoom**. On the picture, click the outer edge of the double ring in the middle of **20**, then **6**, **3** and **11**. Blue lines appear: they should follow the rings and the bull. Choose **Save**, or **Start over** if they are off. Repeat it after moving a camera. **Check dart zoom** shows the saved lines on the current picture.

The board is recorded a second time for this, cropped and at the camera's own resolution. Untick **Zoom in on the last dart** to save that work on a slow laptop.

### Highlight reel

**Highlight reel** collects this tournament's automatically saved highlights, oldest first. Tick or untick **In reel** on any clip, including manual saves. A visit that was undone and entered again appears once. **Preview reel** plays on the scorer, **Play reel on Stage** on Stage, and **Stop Stage playback** ends whatever Stage is playing.

**Export as one file** joins the clips into one WebM video, to keep or share. Stop the buffer first. The file runs at normal speed without the score bar, with each close-up in slow motion after its clip. Board 2 has its own reel on its own laptop.

### Change views during a match

Open **Replays** while recording. Change **AutoDarts angle** or **Player camera**. Use **Refresh cameras** after connecting a new webcam. The previous feed stays on while the next opens. If it cannot open, the previous selection remains. Keep at least one camera on. Camera selection does not change scoring or the AutoDarts setup.

Board 1 starts with Camera 3 rotated 180° for the current camera above 20. Board 2 starts with the board view off. **Make default** saves a preferred angle for future scorer sessions. Choose Off and **Default to Off** for a player-only setup. **Rotate board 180°** changes only that angle in the preview and future footage, including insets. These preferences stay in this browser per board number and camera slot, so check the preview after reconnecting. AutoDarts scoring and calibration are unchanged.

Use **Name this angle** after checking the preview. For example, type **A20** for a camera mounted above 20. Names are reminders for the current scorer session, not permanent hardware identities. They reset when the page reloads, the scorer is locked, or the browser reports a camera device change. Verify the angles after moving a camera or reconfiguring AutoDarts.

With both feeds open, use **Player + inset**, **Board + inset**, **Side by side**, **Player only** or **Board only**. The first two support all four inset corners. Side by side centers and crops the player while keeping the whole board picture. Single-view layouts leave the other camera active for quick switches. Select **Off** to release that feed. A saved replay contains the layout changes as they happened. Earlier footage cannot be reframed.

If the webcam and browser expose focus controls, **Player focus** lets you switch between automatic and manual focus. Use a volunteer at the throwing line to set manual focus with the distance slider if available. Watch for blur when the player walks toward the board. Focus affects the player picture only.

## Highlights on guest phones

Needs Supabase, with the current `supabase/schema.sql` run in its SQL Editor (safe to run again).

1. On the scorer laptop open **Replays** and press **Share with guests** on a saved clip. It is turned into an silent MP4 of about 5 MB, close-up included, and uploaded. Nothing is uploaded without that button.
2. Guests see it under **Live** on the guest page and tap to play. Anyone who has the page can watch.
3. A clip stays online for 14 days. **Shared with guests**, in the same dialog and in Admin under the screen links, changes that per clip or for all, removes clips and copies a link that still works after the event.

Expired and removed clips disappear from the page at once. The file itself is deleted the next time anyone opens a guest page, the scorer or that Admin page, and a phone or cache that already loaded it can keep it for up to an hour.

## One-board highlight rehearsal

Run `npm run rehearsal` and open [the rehearsal page](http://127.0.0.1:5186/scripts/rehearsal.html). Choose **Start one-board test**. Open **Scorer** and **Stage** in separate windows of the same browser profile. Enter **2468** on the scorer. The match starts at 301 with double out. No Supabase tournament is involved.

1. Choose **AutoDarts > Test > Start detection** with the board empty. Wait for Ready. Test shows hits without changing the score. Skip this step for a player-only clip.
2. In **Replays**, choose a board angle and use **Find player cameras** to choose the Eternico. Start the buffer, check the preview and close the dialog.
3. Keep the scorer visible, throw a few darts, then use **Replay now** after 20 seconds. Stage returns to scoring when the clip ends. Escape ends playback early.
4. For automatic highlights, start a fresh test if necessary. Keep scoring on Manual, start recording and tap T20 three times. Wait four seconds, enter three misses for the opponent, then T20, T11, D14. Check **Replays** after four more seconds. Expect a 180 clip and a checkout clip.
5. Download clips to keep a copy. Stop the buffer and detection when done. Refreshing the rehearsal page restores the latest links.

## Two boards

For later, expand **Two-board rehearsal for later** and choose **Start two-board test**. The scorer PIN is **2468** for both boards. Two simultaneous 301 semifinals feed one final. Confirm both results to unlock it.

### Choose when to switch to Board 1

In **Admin > Live > Screens & Guest Link**, enable two boards when both are idle. Set **Reserve matches for Board 1** any time, including during play. Choose **All playoffs**, **Semifinals onward** (includes third place), **Final only**, or **No round restrictions**. For quarterfinals on two boards and semifinals on the automatic board, choose **Semifinals onward** before the first semifinal starts. Current matches stay where they started. This setting controls assignment only. Turn Auto on at the Board 1 scorer separately.

### Run two laptops

In a regular tournament with both boards idle, choose **Admin > Live > Screens & Guest Link > Enable two boards**. Use the board-specific scorer and Stage links. For a second laptop running its own local build, replace only the origin with that laptop's localhost origin and retain the whole hash including the tournament ID and board number. Both must use the same build and Supabase project or the same LAN relay. Rehearsal mode cannot sync across laptops.

Use one unlocked scorer per board. Board 1 can use automatic scoring. Board 2 can stay in Manual with just a player camera. Admin can pause or restart either match under Live Operations. Guests switch boards on the live page. Both matches share standings and the playoff bracket. A team stays reserved until its previous result is confirmed. Board 1 has priority when only one match is available and both boards are idle.

Two-board mode waits for storage confirmation before publishing a score and retries version conflicts from the other board. On Supabase this writes one tournament snapshot per action, so connection speed and snapshot size matter. No video passes through Supabase. Use a test tournament and check database usage and latency before a live event. All devices need this version. Existing one-board tournaments remain in single-board mode unless enabled by the host.

## Measuring accuracy

Test with recording enabled and normal venue lighting. Independently note the actual segments in order and compare them with Test mode, including misses, bounces, doubles, bulls, tight groups and takeouts. Count absent, duplicate and wrong detections separately. A short successful visit cannot establish 99% accuracy. Compare detection with and without recording under similar conditions before relying on automation.
