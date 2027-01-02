# Things only you can verify

How this works: I add items here when something needs a human (ears, a real dartboard, a phone, a stopwatch).
Tell me the result ("1.2 works", "2.1: 4.5 s, 5 s, ...") and I tick the box, write the date and your note, and
act on it (e.g. change the estimator defaults). Items marked `[ ]` are open, `[x]` are verified, `[!]` failed
(then I fix it and reopen it as `[ ]`).

## 1. Audio (stage PC, sound on, after one click on the page)

- [ ] 1.1 Win song fades out over ~1.5 s when the loser's card draw starts (play a match to the end with Power Cards on)
- [ ] 1.2 Win song also fades over its last 3 s if no draw happens (finish a match with cards off, let the song run to the end)
- [ ] 1.3 A reopened match (undo the last dart) stops the song immediately
- [ ] 1.4 The same fade also works with a song uploaded in Admin > Settings > Stage Sounds
- [ ] 1.5 `public/audio/game-win.mp3` now has a 3 s fade baked into its end (ffmpeg, 128 kbps). Listen: smooth ending, no click. The original is in git history (commit before this one) if you want it back

## 2. Real-life timings (give me numbers, I update the estimator defaults)

Use a phone stopwatch with 3-4 people (mix of beginners and better players). Write down every measurement, I
use the median and the spread. Current guesses are in brackets.

- [ ] 2.1 Seconds per dart: from picking up position at the oche to the dart landing, 10 visits per person (guess 4 s, sd 1.5)
- [ ] 2.2 Seconds per visit overhead: third dart lands until the next player's first dart leaves their hand, includes walking, pulling darts, score entry (guess 12 s, sd 4)
- [ ] 2.3 Seconds between legs, finish of one leg to first dart of the next (guess 45 s, sd 8)
- [ ] 2.4 Seconds between matches on one board: last dart to first dart of the next match, with the real tablet + stage (guess 180 s, sd 60)
- [ ] 2.5 Card draw: from the match-winning dart to the card drawn and looked at (guess 25 s, sd 8)
- [ ] 2.6 Playing a card during a match: seconds it adds, and how often teams play one per leg (guess 30 s, 30 % per team and leg)
- [ ] 2.7 How often something goes wrong (dart on the floor, argument, tablet problem) per 15 matches, and minutes lost (guess 5 % of matches, 4 min)

Measured values (fill in, then I rerun `npm run estimate` with them):

| What | Person / group | Values (s) |
|------|----------------|------------|
|      |                |            |

## 3. New features from the last sessions (not yet seen on real devices)

- [ ] 3.1 Nicknames show on the projector stage, matchup and FUT cards (not just in my local test)
- [ ] 3.1b Names, three separate settings in Admin > Settings > Visibility: (1) FUT cards + awards: default Full names, optional guest switch on phones (also the downloaded PNG); (2) Stage: nickname if set (default) or full names; (3) this device only: nicknames next to names in admin. Phones/scorer show full names except FUT/awards
- [ ] 3.2 Nicknames fit on a phone (guest page) and the scorer tablet
- [ ] 3.3 Friends' photos load from `local-data/players/players.json` through "Load mock dataset" and show on the phones without a deploy
- [ ] 3.4 Test tournament created on the real Supabase: switch, simulation buttons, and delete afterwards from the tournament list
- [ ] 3.5 A real (non-test) tournament shows no Test Tournament controls once matches have been played
- [ ] 3.6 Random Czech names and random icons look fine on the stage with 16 players (silhouette for no-photo players)
- [ ] 3.7 `npm run estimate` runs on your PC after `git pull` (needs Node 22.6+)
- [ ] 3.8 Mock tournament: build with `python scripts/build-mock-dataset.py`, load it in Admin > Live > Test Tournament on a fresh 8-team doubles test tournament; look at stage, FUT cards and phone (logos, photos, nicknames)
- [ ] 3.9 Upload a real player photo with the card icon in Admin > Teams (ideally a transparent PNG cut-out): check it on the FUT card, in the downloaded PNG (now 1632 x 2000), on the stage "next match" screen and the round avatar on a phone
- [ ] 3.10 Read `docs/ASSET-SPEC.md` and tell me what is unclear or wrong before you design the frames
- [ ] 3.11 New power cards: on the stage draw a card (dartboard back, spin, face-up, poof; click skips); the card that appears is the one in the team's hand. Check Common (grey), Uncommon (cyan), Rare (purple), Legendary (gold glow)
- [ ] 3.12 Admin > Cards: upload a picture for one power (Card Pictures), see it on a second device and on the stage, then Remove it. Change something in Card Style, Save, reload: it stays and shows on stage and in #/print-cards
- [ ] 3.13 Phone: drag the finger over a card in Cards tab (tilt), the motion-tilt button shows only on the phone; #/print-cards: test print one A4 sheet (colours kept, 63 x 88 mm)
- [ ] 3.14 Old tournament with Silver cards: they show as Uncommon, admin rarity pickers say Uncommon
- [ ] 3.15 Admin > Cards > Card Settings > Limit on playing cards: try No limit, Max cards played, Energy (per match / per leg). In Energy mode set a cost on one card, play cards in the scorer: the button says "Needs 2 energy (1 left)", the hand header shows "energy 1/3", cards show a cost badge, and per-leg energy comes back in the next leg
- [ ] 3.16 Admin > Cards > Card Settings > Draw animation: pick Case opening and Spinning wheel and draw from Minigame Transfers; both should still work on the stage
- [ ] 3.17 Admin > Cards > Card Settings > Draw shows (with Case opening or Spinning wheel): "Rarity, then reveal" (strip / wheel show only rarity names, then the card reveal animation) and "Rarity, then a pack" (pack in the rarity colour, click it on the stage; it opens by itself after 15 s). "The powers (as before)" also ends with the card reveal animation now. The card sways on its own for a few seconds after it lands
- [ ] 3.18 Admin > Cards > Card Settings > "Same copies for every card of a rarity": type a number for Legendary, all Legendary cards get it; the per-card list below shows the same value
- [ ] 3.19 Energy mode: the cost ball is red on a card the team cannot afford (guest page hand, scorer button), grey/white when it can
- [ ] 3.20 Score keeper text (stage, scorer, phones): "Score keeper: Team" (reason in brackets only with Admin > Settings > Scorer Tablet > "Say why a team keeps score"), with "Next game: X vs Y" only where the matchup is not already shown; check an Admin duty too. After a match, press the end-of-match button on the scorer (try each of the four texts under "End of match button"; the long ones must fit the tablet): the stage starts switching between next match and standings
- [ ] 3.21 Standings (stage, phones, admin Results) show a Chk% column. Admin > Visibility: switch it off, and try the three bases (Darts at a double, Visits from 170 or less, Legs played). Percentages need a completed match; "-" before any chance
- [ ] 3.22 Admin > Rules > Checkout: pick "Single or double out" and switch on the double checkout bonus; a treble that would finish is a bust, a double finish earns the extra points
- [ ] 3.25 New tournament, 6 teams, 1 group: "Teams in the playoffs" = All 6 teams (places 3-6 play a Qualification round), and Top 4 with "Who Is Not Last match" on (try all three times it can be played, and moving it in the schedule); check both on the stage and a phone

## 3b. Theme readability (default is now Pop + light blue; I only looked at the scorer keypad, admin and a dark background)

Check each screen in Pop with the default light blue, then once with a custom background (Admin > Settings > Theme).
Look for: text hard to read, buttons or tiles that vanish into the background, orange/dark leftovers from the old look.

- [ ] 3b.1 Theme panel: the Primary / Secondary / Background rows at the top work, "Theme default" resets each, "Back to default" restores Pop + light blue. Check the panel scrolls fully when the window is not fullscreen
- [ ] 3b.2 Scorer keypad, all four layouts (Admin > Settings > Scorer Tablet, or Keypad on the tablet): S/D/T tiles, Bull, Miss, Undo readable; the Double/Triple modifier buttons readable when pressed (I only saw the default rows layout)
- [ ] 3b.3 Scorer PIN screen (before login): keypad tiles are pale cream with no outline, probably hard to read. Admin login also shows the old dark look until a tournament loads
- [ ] 3b.4 Stage (projector): scoreboard, score caller, next match, standings, join QR, card events overlay
- [ ] 3b.5 Stage memes: all 9 placeholders (Admin > Settings > Stage Memes > Test on stage) and your own images, frame and caption fit the box corners
- [ ] 3b.6 Guest phone page: schedule, standings, soundboard, hand of cards, FUT cards
- [ ] 3b.7 Power cards: card look, draw animations (reveal, case opening, wheel), active effects, rarity colors
- [ ] 3b.8 Admin: every tab (Live, Results, Teams, Power Cards, Awards & FUT, Settings), modals, badges and warnings (red/yellow on cream)
- [ ] 3b.9 Match screens: leg start panel, coin toss, checkout routes, duty banner, match summary, practice mode
- [ ] 3b.10 Print cards page and board map (should not change, confirm)
- [ ] 3b.11 Custom background: try one dark and one light, check text, panels and the header buttons on scorer, stage and admin. No automatic contrast check exists, so dark-on-dark is possible with unlucky picks
- [ ] 3b.12 Existing tournaments that never had a theme saved now switch to Pop; ones with a saved theme keep it. Confirm on a real tournament

- [ ] 3.24 "Photo guide" button (library, new tournament, Teams): download both templates on the live site, make one photo in Canva with them and check it on the FUT card

## 4. Older open items

- [ ] 4.2 All devices on the same app version (the "new version, tap to reload" banner clears after one tap)
- [ ] 4.3 Full test night on tablet + PC stage + phones over Supabase, note everything that annoys you

## 5. One-off matches

- [ ] 5.1 Start a match against real Supabase (admin > New match), play it on the tablet with the stage open
- [ ] 5.2 Scan the QR code with a phone or tablet on the published site and unlock with the PIN
- [ ] 5.3 Send the scorer link to another network (friend or mobile data): enter darts and see them appear on your screen
- [ ] 5.4 "Sound on" on the tablet without the stage: win song and score caller are audible
- [ ] 5.5 Add a new player with a photo taken on the phone
- [ ] 5.7 History & stats includes games from a non-test tournament; Source and the tournament tick boxes change the numbers as expected

## 6. Power Cards in matches and checkout suggestions (branch `power-cards`)

- [ ] 6.1 Draft on the real tablet: hand it over between the two sides; the cards are readable and easy to tap
- [ ] 6.2 Play a match with cards and the stage open: card animations, Random Power and Shot Clock behave
- [ ] 6.3 The same without the stage: it is clear on the tablet which card is active
- [ ] 6.4 Checkout suggestions: three lines are readable from the oche with a straight-out match
- [ ] 6.5 "Close card on stage" on the tablet closes the card on the real stage PC
- [ ] 6.6 New memes on the stage (bust, 180, bed and breakfast, same score) animate smoothly, and the bust and ton-plus sounds are the right volume

## 7. Free-for-all, sounds and stats (merged to main, not yet tried on real devices)

- [ ] 7.1 Free-for-all with 4-8 library players: stage, scorer (Normal, Compact and Focus look) and a guest phone all stay in step; the wheel hides who is next until it stops
- [ ] 7.2 Focus look on the real tablet: thrower's card, other players in one row, history of visits, finishing route under the keypad
- [ ] 7.3 Win song, leg-win sounds (4 variants), game-on sound: audible on the stage and on a tablet with Sound on; each can be switched off in the extras
- [ ] 7.4 Caller: "Name, your throw" after a visit, "Name, you require 40" instead on a finish; names are read by a Czech voice (Admin > Sounds shows which voice was found; Windows needs the Czech speech pack)
- [ ] 7.5 Referee clips 100, 140, 180 play instead of the meme sound (no two sounds at once); 180 plays once with the caller on and off
- [ ] 7.6 Memes: bed and breakfast only for single 1-5-20, three of a kind (spiders / baseball), same score with the three switches in Admin > Memes; new images and sounds look and sound right
- [ ] 7.7 Dart sounds: the single 20/19/18 thud (off by default), the miss swoosh, no delay on the first dart
- [ ] 7.8 Scorer rematch (one-off match): Rematch button asks for the Admin PIN, changes BO and 301/501, the tablet carries on unlocked, the old match stays in history
- [ ] 7.9 Admin > Settings > Admin PIN: changing or turning off needs the admin username and password
- [ ] 7.10 History: checkout %, best leg (1v1 and free-for-all), 301/501 and BO filters, tournaments All/None; free-for-all games show a tag, not "Free-for-all:" in the name
- [ ] 7.11 Admin page of a free-for-all has no keypad (settings and a live board only)
- [ ] 7.12 Free-for-all games **Killer**, **Ludo** and **Tennis** (Admin > Free-for-all > Game): play one of each on the real board with AutoDarts; the lit numbers and hearts are readable from the oche, the caller ("Tom loses a life", "Deuce") sounds right, and the explosion when somebody goes back to 0 in Ludo is loud enough
- [ ] 7.13 **Tennis** extras on the real stage: the ace, failed serve, net and out animations look and sound right with the caller on, the ball stands beside the server, and a game with sets and "Respect doubles and triples" works
- [ ] 7.14 **Killer** with Style: Chaos (Admin > Free-for-all > Killer): the numbers for chest, heart, shield and trap are readable from the oche, the animations and their sounds are not too long or too loud, and a game with your group does not drag on
- [ ] 7.15 **Monster (co-op)**, one monster fight and one dungeon on the real board: it is clear which number dodges, the doors (left or right half of the board) work with AutoDarts, and Normal feels neither too easy nor too hard
- [ ] 7.16 **Dungeon with floors and rare items**: play a run of 2 floors; the animations of rare and epic finds look and sound right, everybody understands their items (guest phones: What the items do), and Normal is hard enough
- [ ] 7.17 **Tennis**, second round: the crowd for an ace sounds good, the great shots (Unreturnable shot, Bomb down the line, Couldn't reach this one) look good on the real stage, the dots for sets and games are readable from the oche, and the statistics after each game make sense
- [ ] 7.18 **Wild dungeon** (new stage screen, weapons, small enemies, great attacks, poison, curses, prison, bets, health bar): play one run with Hearts and one with Health bar on the real board; the numbers and the list on the right are readable from the oche, a new item stays long enough to read, the caller is no longer annoying and says names in Czech, the new sounds (poison, curse, alarm, combo) fit, and Normal is hard enough
- [ ] 7.19 **Dungeon, new things one by one** (start a new game: a running one keeps its old rules): the first fight is simple and every later fight brings something new; you sometimes aim for a shield on purpose; the monsters feel different (spider locks, snake poisons, bat flies, ghost disappears, ogre only stopped by a shield); the strike at half health is clear and fair; a lock on the dodge number is easy to see; play each mini game once (bet, old lock, rats, double or nothing, four cups)
- [ ] 7.20 **Dungeon, angry monsters** (start a new game): good news (gold, light) and bad news (dark red, ash) are easy to tell apart; the grey dashed lines on the health do not disturb the number; the hydra with three heads is fun and not too long (odd, even, all for half); the slime in two halves, the goblin that runs away, the tired ogre, the ink of the kraken and the candles of the demon are easy to understand on the stage
- [ ] 7.21 **Dungeon, spare dodges** (start a new game): a double on a blue number dodges and keeps one dodge for later, a triple keeps two; the blue badge next to the name shows how many; the next attack that would hit you uses one; AutoDarts sees the doubles and triples
- [ ] 7.22 **Dungeon, ring attacks and dark magic** (start a new game, with AutoDarts on Auto): the ring where the dart really is matches the damage, for the bull, the triple ring (dragon, minotaur) and the double ring (hydra); a dart off the board leaves 10 health or one heart; scored by hand they never come; magic shields lie on the board from the second fight on; dark magic is easy to understand (hit a magic shield, the next dart says how much) and not too hard

## 8. Remote play (two phones at two boards, real Supabase)

- [ ] 8.1 New match with "Remote play" on: send the scorer link + PIN (Share invite under Live Operations), both phones type the PIN and see "Who are you?"
- [ ] 8.1b Every phone presses "I'm ready"; when all have, the match starts by itself: coin toss animation on every phone (or tap the bull-up winner), then the starter's keypad unlocks
- [ ] 8.1c Power cards remote: each phone picks/plays only its own cards; with "Hide hands" on you do not see the other side's cards, with it off you see them but cannot play them
- [ ] 8.1d Bull-off on the board ("Who throws first: Closest to bull"): each side taps where its dart landed and confirms (one tablet in turn, or each phone its own side remote); closest wins, the board shows both darts, then the game starts by itself; both in the inner bull = throw again
- [ ] 8.2 Each phone picks its side: keypad works only on your turn, the other phone shows "Waiting for X to throw", darts show up on both phones within a second
- [ ] 8.3 Undo works only for your own last darts; after the opponent threw, your Undo says "Ask to undo": their phone gets Allow/Decline, Allow takes back their darts and yours and it is your turn again
- [ ] 8.3b Neither phone gets stuck on the wrong turn (if one ever does, it should fix itself within about 5 seconds)
- [ ] 8.4 "Score for everyone (admin)" asks for the admin PIN and then lets one phone enter both sides
- [ ] 8.5 Rematch (tablet or admin): both phones move to the new match without typing the PIN again and keep their side
- [ ] 8.6 Free-for-all with Remote play: 3+ phones, each picks a player, order shuffle/wheel still fine
- [ ] 8.7 Phone scorer (any phone, also as a tablet backup): one-line top bar with the menu button, both scores, keypad fits without scrolling (Double/Triple + 1-20, 25 / 50); free-for-all opens in the Focus look; a tablet still shows the old layout
- [ ] 9.1 Practice vs Bot (Admin > Practice > vs Bot): pick a player and the Club bot, 301, first to 2; the bot's darts appear one by one, your keypad is locked while it throws, Undo takes back your last dart (and the bot's visit after it)
- [ ] 9.2 After the match: Save result, then the "Against the bot" table under the player shows the level with your record, avg and checkout %; switch the finish mode tabs; with 2+ levels played an "All bots combined" row appears
- [ ] 9.3 Feel check: does each level feel about right (Beginner easy, Pro wins most legs in 15-17 darts)? Custom bot with a low vs high visit spread feels steady vs streaky
- [ ] 9.4 Random targets: 3 darts per target by default, each dart shows a green tick or red cross; switching to 2 or 1 darts works; Singles/Doubles/Trebles switches and the Only... buttons, the % boxes grey out when only one ring is on
- [ ] 9.5 Checkout drill with 10+ darts per attempt: slots fit and the drill finishes
- [ ] 9.6 Dartboard picture (Board / Hide board): on PC and laptop it sits next to the keypad, on a tablet inside the target box, on phones it is off at first and small when switched on; the lit bed is easy to spot (even a treble)
- [ ] 9.7 Bot on the scorer and stage (Practice > vs Bot, pick a player, switch on "Play on the scorer and stage", Start on the scorer): admin opens the match with its PIN; on the scorer tablet you enter your darts and the tablet throws the bot's darts by itself (pause, then one by one); the stage shows the bot with a robot picture, caller and sounds work
- [ ] 9.8 Undo on the scorer after the bot threw takes back the bot's visit and your last dart, and the bot does not throw again until you have
- [ ] 9.9 After the match, open Admin (any device, e.g. your phone): the result is in the player's "Against the bot" table in Practice and not in History & stats; the bot match shows in the matches list with a "vs Bot" badge while it is live, and is gone once another match goes live (or Stop Live) and the admin list is opened again. Picking You or Bot to throw first: you are on the left, the scorer says "Picked in Practice"
- [ ] 9.10 Throws first = Coin toss: a coin toss on the scorer (on the stage too) and on the Practice-page match a "Coin toss: X throws first" note; First to goes up to 7
- [ ] 9.11 Pop theme everywhere: login, tournament list, Practice and History with no tournament open
- [ ] 9.12 Bot speed slider (Practice > vs Bot): Very fast to "Like a real throw"; the bot's darts come slower or faster on the Practice page and on the scorer, Normal is the same as before

## 10. AutoDarts and replays (branch `feature/two-board-tournaments`)

Passed the unit tests and browser tests (Playwright) with a simulated board and cameras. Nobody has tried these on the real board and cameras yet. Guide: `docs/autodarts.md`.

- [ ] 10.1 Admin sets the board to automatic: every match, free-for-all and practice game starts on Auto; "Manual this game" lasts one game
- [ ] 10.2 Cameras set up once in Admin start by themselves when the scorer opens, and come back after unplugging one
- [ ] 10.3 Scores are right over a full match: trebles, doubles, bulls, misses, bounce-outs, a bust, a checkout
- [ ] 10.4 Bull-off in a match and in a free-for-all with 4+ players: the drawn darts match the real ones, and it carries on after three darts are taken out
- [ ] 10.5 Replays after a 180, a checkout and a last-dart T17-T20: the dart is in the picture and the timing feels right
- [ ] 10.6 Dart zoom: the blue lines fit the real camera picture, and the close-up is centred on the dart and sharp enough
- [ ] 10.7 Player and score bar, highlight reel, a downloaded clip and the reel exported as one file (both with the close-ups)
- [ ] 10.8 Free-for-all: a bust returns to the score before the visit, averages look right, the light-blue thrower is readable
- [ ] 10.9 Stats of a finished match open from the history page
- [ ] 10.10 Laptop on localhost with a phone on the live site (after publishing): the QR code on Stage opens the live site, and scores from AutoDarts show up on the phone
- [ ] 10.11 A long evening with recording on: the laptop keeps up and detection is as good as without recording
- [ ] 10.12 Checkout memes: madhouse (double 1), bull, 100+ and big fish (170) show without a meme sound; with instant replays on, the meme waits behind the replay and comes back after it. Other checkouts show no meme
- [ ] 10.13 iPhone scorer: "Sound on", flip the ringer switch to loud, reload the page and tap once: the caller and leg sounds play
- [ ] 10.14 Admin > Practice on a phone and on the tablet (upright and sideways): Free leg and vs Bot fit without scrolling; typing a visit total such as 85 works
- [ ] 10.15 Highlights on phones (after running `supabase/schema.sql`): share a clip on the laptop, play it on an iPhone and an Android phone on mobile data, change how long it stays, remove it
- [ ] 10.16 Set **Also save visits of** to 80 or more in Replays, play a match with the buffer running: big visits are saved, and at the end the scorer offers the match highlights (Watch, Play on Stage, Save as one video)
- [ ] 10.17 Free-for-all Stage on the projector: **Board in the middle** and **Spotlight** are readable from the oche, Admin switches them during a game, and with AutoDarts the numbered markers sit where the darts really landed
- [ ] 10.18 Clip folder: choose a folder in Replays, save clips in a match, find them under the event and match with readable names; restart the browser, allow the folder again, and the clips saved meanwhile appear
- [ ] 10.19 A last dart in T17 to T20 is saved as a clip, and the clips of a finished match open from Admin's match history on the same laptop
- [ ] 10.20 Replays > Instant replays on Stage: tick **Play automatically after**, set **Visits of** to 80 or more; a visit of 80+ replays on Stage about 4 seconds after its last dart
- [ ] 10.21 Admin > Settings > Visibility > **Stage: dartboard in the middle**: play a 1v1 and a 2v2 with AutoDarts on the projector; the markers sit where the darts really are, the blue / yellow / pink checkout colours are easy to tell apart from the oche, and the last visits are readable
- [ ] 10.22 Sound in clips: Replays > **Find microphones**, pick the webcam's one, score a checkout and shout for 8 seconds; the saved clip has the shouting in step with the picture, Stage plays the replay without it, and the clip shared to a phone is silent
- [ ] 10.23 **Save as one video** and **Export as one file** in Brave while recording: an MP4 with sound lands in Downloads and plays on a phone
- [ ] 10.24 **Restart board** (in the AutoDarts bar, in every game): when AutoDarts still waits for darts that are gone, take all darts out, press it once, and after a few seconds it says Ready and sees the next dart

## Done

(ticked items move here with the date and your note)

- [x] 5.6 Real Supabase: switch a finished match Ranked/Fun, move it to trash, restore it, and check History & stats follows each time
  - 2026-12-05: user ran the match, history, Ranked/Fun, trash and restore steps on the dev server against real Supabase: all work.

- [x] 4.1 Supabase `supabase/schema.sql` re-run for the Admin PIN (Dashboard > SQL Editor > New query > paste > Run), then try the PIN on the tablet
  - 2026-12-04: done, user has been logging in to admin with the PIN for a while.
- [x] 3.23 Player library: re-run `supabase/schema.sql`, then add a player with a photo under Admin > All tournaments > Player and team library, create a tournament with "Draw teams randomly", check the photos on the stage and a phone, and that the library is the same on the other computer
  - 2026-12-05: user reports it works.
