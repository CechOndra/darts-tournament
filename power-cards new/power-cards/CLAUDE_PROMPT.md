# Prompt to paste into your Claude agent (in the Darts Tournament Live repo)

Copy everything below the line. Put the `power-cards/` folder from the zip next to the repo (or inside it) first.

---

I have a React 19 + TypeScript + Vite + Tailwind app (Darts Tournament Live, deployed on GitHub Pages, data synced through
Supabase / local relay). It already has 17 power cards in 4 rarities (Legendary, Rare, Silver, Common) with all game logic
working: drawing after a match, playing on a targeted turn, effects shown on the stage, admin tab "Power Cards" where cards
can be re-rated, disabled, and have counts/odds changed.

**I only want to change how the cards LOOK and ANIMATE.** The `power-cards/` folder is a framework-free reference
implementation (CSS + ES modules) of the new design. Do not touch the engine, the card definitions' behaviour, odds, effects,
event-sourcing, undo, or sync. Show me a short plan before changing files, then do the work.

## What the reference gives you
- `src/power-card.css` + `src/looks.css` — all styles. Classes are prefixed `pc-`, `pc2-`, `pcf-`, so nothing clashes. Load both globally (power-card.css first). Card size comes from `--pc-w` (fixed 5:7 ratio, everything scales with it).
- `src/power-card.js` — `renderCard(card, {index,total,look,colors,options})` returns one card DOM element. With no colors/options it uses `PRESET` (my chosen design: look **flat**, all my colours and options, 4 rarity tiers). `presetFor(look, tier)` returns the defaults for one tier. `renderBack({color})` is the dartboard card back. `attachTilt()` = hover/drag holo tilt. `createGyro()` = phone gyro tilt. All options are documented in the comment above `applyOptions`.
- `src/reveal.js` — `playReveal(card, {index,total,look,colors,options,backColor,gsap,onDone})`: rise, spin with wobble, land face-up, hold, particle poof, click to skip. Needs GSAP (`npm i gsap`).
- `src/icons.js` — icons (game-icons.net, CC BY 3.0, credit in LICENSES.md). `src/fonts/` — fonts (OFL).
- `playground/playground.html` — open it in a browser: every setting live. `playground/main.js` + `page.html` are its source, to port the settings panel.
- `SPECS.md` — card/font/image dimensions. `demo/index.html` — minimal working example.

**Design decisions already made (keep):** Flat look is the default; dartboard back; keep `classic` working as a fallback
(`look:"classic"`). The default settings are in `PRESET` in `power-card.js`. If I later paste a settings JSON exported from the
playground (`{look, colors, opts, back}`), it replaces `PRESET`'s values (same shape: `colors`, `options`=`opts`, `back`).

## Card data the renderer expects
`{ name, rarity: "common"|"uncommon"|"rare"|"legendary", kind, icon, effect, when, limit, cost?, board?, image? }`
- `kind`: short badge text (REPLAY / GAMBLE / RESTRICT have built-in icons; any short word works, others get a dart icon).
- `icon`: a key from `icons.js`. Map each of my 17 powers to a fitting icon (add new game-icons to `icons.js` if none fits).
- `effect`: the rule text. `when`: when it is played, written WITHOUT "Play" (the renderer prints "Play " + lowercased text). `limit`: restriction line.
- Take `effect`/`when`/`limit` from the rule text I already have in the app. Do NOT change any rule. If my data has only one description, put it in `effect` and write short `when`/`limit` lines that only restate existing behaviour; list every card where you had to write them so I can check.
- `cost`: my cards have no cost, so set `options.cost:false` everywhere (the PRESET shows cost badges).
- `board`: optional (`"even"|"odd"|"double"|"triple"`) shows a lit dartboard instead of the icon. Good for Parity Lock / Double-Edged Sword style cards.
- `image`: URL or data URL of the picture shown in the art window (see below).

## Rarities: the app moves to the design's 4 tiers
The app's rarities become **common, uncommon, rare, legendary** (the design has exactly these 4 tiers). Old app name -> new:
| Old (app) | New | Design look |
|---|---|---|
| Common | Common | silver/grey card, subtle |
| Silver | Uncommon | cyan, smooth blue holo |
| Rare (blue) | Rare | purple/pink, full-spectrum rainbow holo |
| Legendary (orange) | Legendary | gold, animated molten edge, pulsing glow, rainbow holo, longest reveal |
- Rename the user-facing labels and the colour tokens in `index.css` (use the design's colours, not the old blue/orange) in the admin, stage, hand, print view and rarity pickers. The 5 Legendary powers stay Legendary, the 4 old Rare powers stay Rare, the 6 Silver powers become Uncommon, the 2 Common stay Common.
- Do not break stored data: if rarity ids are saved in Supabase / local storage / admin overrides, keep reading the old ids (`silver` -> `uncommon`) with a small migration or alias map, and write the new ids from now on. Tell me what you did.
- Pass the rarity straight to the renderer (`rarity: "common"|"uncommon"|"rare"|"legendary"`); no colour overrides are needed. Per-tier colours can still be changed in the admin card style settings.

## What I want you to do
1. Read the project first: `PowerCard.tsx` and its 4 sizes (small in a team's hand up to xl 384 px wide on the stage), the draw animations (CS2-style crate opening, wheel of fortune), the stage's active-effects display, the admin Power Cards tab, `#/print-cards`, and how settings are stored/synced. Tell me what you found.
2. Copy `power-cards/src` into the app (Vite handles `url()` fonts), import both CSS files once, `npm i gsap`. Check Tailwind's preflight doesn't break anything (box-sizing, button/img resets, `font-family`); fix by scoping, not by editing the reference CSS rules.
3. Replace `PowerCard.tsx` with a component that renders the new card. Simplest and safest: a thin React wrapper that calls `renderCard()` in `useLayoutEffect` and mounts the element in a ref (re-render on data/options change). Keep its current props and 4 sizes: size = width via `--pc-w` (xs..xl; xl = 384 px wide). Add types (`.d.ts` or `allowJs`) for the JS modules.
4. Call `attachTilt()` once on load. Add a gyro toggle button like `demo/index.html` (only if `createGyro().supported`, on a user tap; needs HTTPS, which GitHub Pages has).
5. Animation: when a card is drawn or revealed, use `playReveal()` with `gsap` (dartboard back, then the face). Keep my draw logic exactly (what is drawn, odds, timing of when the result is committed); only swap the visual reveal. Keep the old crate/wheel components behind a single flag `CARD_REVEAL = "new" | "legacy"` (default `"new"`). On the stage the active effects use small cards.
6. Pictures per power: add an optional `image` per power card in the admin Power Cards tab (upload or paste URL, with a clear/remove button, show a preview). Store it the same way the rest of the admin settings are stored and synced (Supabase / relay). Uploaded images must be downscaled client-side to the recommended size below and saved as WebP/JPEG (about 300 KB max), so sync stays small. Next to the upload show: "Recommended 676 x 358 px (ratio 1.89:1), shown cropped to fill, keep the subject away from the bottom edge".
7. Card style settings in the admin (new section in the Power Cards tab): port the playground's settings panel (`playground/main.js`): look, colours per rarity (card, edge, glow, glow strength, icon visibility/glow), cost badge on/off/size/position/shape/holo, title bar, image outline, power-type badge, edge width, rarity text, numbering, fonts, texture, scattered icons, image inset/lower, back colour. Save as one JSON `{look, colors, opts, back}` in the same synced settings, load it into `renderCard`/`playReveal` options, with "Reset to default" (= `PRESET`). Show the recommended image size under the image sliders like the playground does. Only the card style, not game rules.
8. Printing `#/print-cards`: render with the same component. Sizes in print are 63.5 x 88.9 mm (set `--pc-w` in mm or 750 px at 300 dpi), numbering hidden, cost inside (those are the defaults), check page breaks. Colours must survive "print backgrounds" (tell me if the browser needs that switched on).
9. Add the icon credit "Icons: game-icons.net (CC BY 3.0)" to the footer/about.

## Rules
- Don't change game logic, scoring, odds, counts, event-sourcing or the stored power definitions beyond adding the optional `image` and the style settings.
- Keep card text as real live text; keep the 5:7 ratio and the `pc-`/`pc2-`/`pcf-` class names. Change appearance through options, colours and the CSS variables in `looks.css`, not by editing rules all over.
- Keep `look:"classic"` working. Respect `prefers-reduced-motion`.
- Czech UI strings stay as they are; any new admin labels should follow the app's existing language.

## Check your work
- All 17 powers render with correct text in all 4 rarities, sizes xs..xl, and on the stage; no rule text changed (list any `when`/`limit` lines you wrote).
- The 4 tiers are visibly different: Common grey, Uncommon cyan holo, Rare purple rainbow holo, Legendary gold with glow. Old saved rarity ids still load.
- Reveal: dartboard back, spin, face-up, poof; click skips; the drawn card is the same one the game logic chose.
- Uploading an image shows it in the art window, syncs to a second device, and removing it brings the icon back.
- Changing a card style setting in the admin updates cards on the stage and in the print view, and survives a reload.
- Hover tilt on desktop; drag tilt on a phone; gyro button only on touch devices.
- `npm run build` passes, existing tests pass, no console errors, nothing else changed visually.
