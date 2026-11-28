# Power cards - drop-in design

Framework-free card design: live text, four rarity designs (common silver / uncommon cyan holo / rare purple rainbow holo / legendary gold with glow), the default **Flat** look
(solid colours, image slot, cost badge), holo tilt on mouse and touch, gyro tilt on phones, a dartboard card back and a
reveal animation. Looks `arcade`, `premium` and `classic` (the original) are kept as alternatives and fallback.

```
src/power-card.css      Classic look + shared mechanics (tilt layers, reveal stage, fonts)
src/looks.css           Flat (default), Arcade, Premium, card back, all option styles
src/power-card.js       renderCard, renderBack, PRESET, presetFor, attachTilt, createGyro  (all options documented at the top of applyOptions)
src/reveal.js           reveal animation: rise, spin, land, hold, particle poof (needs GSAP)
src/icons.js            icon set (game-icons.net, CC BY 3.0)
src/fonts/              Bebas Neue, Barlow Condensed, Anton, Oswald, Roboto Condensed (OFL)
demo/                   working example + sample cards + gsap.min.js
playground/             playground.html = the standalone settings playground (open it in a browser);
                        main.js + page.html + build.mjs = its source, to port the settings panel into an admin page
SPECS.md                card, font and image dimensions
CLAUDE_PROMPT.md        paste-ready prompt for your Claude agent
LICENSES.md             credits you need to keep
```

Demo: `cd power-cards && python3 -m http.server 8000`, open http://localhost:8000/demo/ .
(Use a server. Gyro needs a phone and HTTPS, or localhost.)

## Use
```js
import { renderCard, renderBack, presetFor, PRESET } from "./src/power-card.js";
import { playReveal } from "./src/reveal.js";
el = renderCard(card)                                    // look, colours and options come from PRESET
el = renderCard(card, { look, colors, options })         // override; presetFor(look, rarity) = the defaults
playReveal(card, { look, colors, options, backColor, gsap })
```
Card: `{ name, rarity: "common"|"uncommon"|"rare"|"legendary", kind, icon, effect, when, limit, cost?, board?, image? }`.
`when` is written without "Play"; the renderer adds it. `image` = URL or data URL for the art window.
The playground's "Your current settings" box exports `{ look, colors, opts, back }`, which is the same shape as `PRESET`.
