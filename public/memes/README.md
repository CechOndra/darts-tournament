# Stage memes (drop-in folder)

Images: square, 800 x 800 px (at least 600 x 600). Everything is shown as a square, so other shapes get cropped.
Each meme pops up on the stage after the visit that triggers it. The `.svg` files here are
placeholders: put your own image next to them with the same name and it is used instead
(`.png`, `.jpg`, `.gif` or `.webp`; the first one found wins, the placeholder is last).

| File name           | Suggested meme                    | Shown when                                              |
| ------------------- | --------------------------------- | ------------------------------------------------------- |
| `same-score`        | Two Spider-Men / DiCaprio pointing | Same score as the opponent who just threw, your teammate or yourself (admin picks which) |
| `consistency`       | Three Spider-Men pointing         | All 3 darts on the same number                          |
| `sixty-seven`       | your pick                         | Exactly 67                                              |
| `three-ones`        | Biting lip, hope nobody saw that  | Three single 1s in one visit                            |
| `maximum`           | Leo cheers                        | 180                                                     |
| `ton-plus`          | Stonks                            | 100 to 179                                              |
| `bed-and-breakfast` | Bed and breakfast                 | Single 1, 5 and 20                                             |
| `bust`              | This is fine (dog in fire)        | Bust                                                    |
| `all-miss`          | Visible confusion                 | 3 darts, 0 points                                       |
| `big-fish`          | Fisherman with a huge catch       | Checkout of 170                                         |
| `big-checkout`      | Galaxy brain                      | Checkout of 100-167                                     |
| `bull-finish`       | Mic drop                          | Finishing on the bull                                   |
| `madhouse`          | Madhouse                          | Finishing on double 1                                   |

Several versions: add `bust-2.webp`, `bust-3.webp`... (up to 8, no gaps in the numbers). One is picked at random each time, never the same twice in a row. Each can have its own sound (`bust-2.mp3`).

Optional sound: `<name>.mp3` plays with the meme (otherwise the admin can turn on spoken captions).

`sent-back.mp3` has no image: it plays when a player is sent back to 0 in Ludo.

Keep images under ~500 KB. Everything in this folder is publicly downloadable from the site,
so only use images you are happy to publish.
