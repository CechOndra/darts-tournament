# Power card specifications

## Card size

Every card is a fixed 5:7 portrait rectangle (ratio 0.714, the same as a standard poker / trading-card: 63.5 x 88.9 mm, 2.5 x 3.5 in). Everything inside scales with the card width, so one card can be shown at any size.

|  | Size |
|---|---|
| On screen, default | 320 px wide x 448 px tall (CSS: min(72vw, 320px)) |
| On screen, comfortable range | 260 - 400 px wide. Below about 180 px the small text gets hard to read. |
| Reveal animation | up to 66% of the screen height |
| Print, 300 dpi | 750 x 1050 px (63.5 x 88.9 mm) |
| Print, with 3 mm bleed | 821 x 1121 px (69.5 x 94.9 mm); extend the edge colour into the bleed |
| Print, 600 dpi | 1500 x 2100 px |
| Corner radius | 5% of the width (about 3.2 mm printed) |
| Safe margin for print | keep text and the cost badge at least 3 mm (36 px at 300 dpi) from the cut edge. 'Inside' cost positions already do. |

## Fonts

All text sizes are in em, relative to the card width divided by 22 (at 320 px that is 14.5 px, at 750 px it is 34 px). Fonts are free (SIL Open Font License) and bundled in src/fonts/. Title and body font can be changed in the options (Bebas Neue / Anton / Oswald and Barlow Condensed / Roboto Condensed / Oswald).

| Use | Default font | Size (em) | At 320 px | At 750 px |
|---|---|---|---|---|
| Card title | Bebas Neue 400 | 1.9 - 1.95 | 28 px | 66 px |
| Power text | Barlow Condensed 700 | 1.42 | 22 px | 51 px |
| WHEN / LIMIT lines | Barlow Condensed 600-700 | 1.12 | 16 px | 38 px |
| Power type badge | Barlow Condensed 700, spaced | 0.86 - 1.1 | 13 px | 31 px |
| Footer (rarity) | Barlow Condensed 700, spaced | 0.8 | 12 px | 27 px |

## Artwork (image inside the card)

The picture fills the art window and is cropped to fit (centred, no stretching), so use an image with the same shape as the window or a bit larger. The sizes below are the visible window on a 750 x 1050 card (300 dpi print). Use that size for print, and 2x for sharp screens on phones.

| Look | Art window at 750 px | Ratio | Recommended image | Offset from card edge |
|---|---|---|---|---|
| Arcade | 646 x 329 px | 1.96 : 1 | 646 x 329 px (2x: 1292 x 658) | left 52 px, top 137 px |
| Flat (default settings) | 676 x 358 px | 1.89 : 1 | 676 x 358 px (2x: 1352 x 716) | left 37 px, top 137 px |
| Premium | 671 x 331 px | 2.03 : 1 | 671 x 331 px (2x: 1342 x 662) | left 40 px, top 137 px |
| Classic | 675 x 332 px | 2.03 : 1 | 675 x 332 px (2x: 1350 x 664) | left 37 px, top 121 px |

Formats: PNG, JPG or WebP. For web use keep each image under about 300 KB (WebP or JPG at 80%).

Keep the subject away from the edges. The power type badge covers the bottom of the picture (about 26-30 px of 1050 on Arcade / Flat / Premium), and with 'Icon over image' on, the middle of the picture is covered by the icon.

The Flat figures use the default settings (edge 0.25 em, image inset 10, image lowered 3). Changing 'Image inset', 'Image lower' or the edge width changes the window; the playground shows the new recommended size under those sliders.

Image outline (rarity colour) is drawn around the window, not over the picture, so it never hides artwork.

## Options and card data

Card fields: name, rarity (common / uncommon / rare / legendary), kind (REPLAY / GAMBLE / RESTRICT or any short word), icon, cost (number), effect, when (written without the word Play, it is added automatically), limit, board (even / odd / double / triple, optional), image (optional URL).

- Cost badge: default position is inside the card (top left in the default settings) so it prints safely; 'Corner' positions hang over the edge like on screen.
- Card numbers (01 / 10) are hidden by default; turn them on in the options.
- Colours: card, edge and glow can be set for all cards or for one rarity. The card back has its own colour.
- Default look is Flat. All defaults live in `PRESET` in src/power-card.js (look, back colour, per-rarity colours, options).
- Settings made on this page are saved in your browser only.

