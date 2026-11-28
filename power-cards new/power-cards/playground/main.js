import "../src/power-card.css";
import "../src/looks.css";
import gsap from "gsap";
import cards from "../demo/cards.sample.json";
import { renderCard, PRESET, renderBack, attachTilt, createGyro } from "../src/power-card.js";
import { playReveal } from "../src/reveal.js";

const $ = (id) => document.getElementById(id);
const RARS = ["common", "uncommon", "rare", "legendary"];
const LOOKS = [["flat", "Flat"], ["arcade", "Arcade"], ["premium", "Premium"], ["classic", "Classic"]];

// what each look uses when you change nothing (used to show the picker's starting value)
const NAVY = { common: "#294466", uncommon: "#1e4684", rare: "#17488f", legendary: "#17488f" };
const BODY = { arcade: NAVY, premium: NAVY, flat: { common: "#1d1e23", uncommon: "#1d1e23", rare: "#3a1d4f", legendary: "#5e5f16" }, classic: { common: "#17488f", uncommon: "#17488f", rare: "#17488f", legendary: "#17488f" } };
const EDGE = { common: "#dbe6f3", uncommon: "#5fe6ff", rare: "#ffd24d", legendary: "#ff7a1a" };
const FLATEDGE = { common: "#aeb6c2", uncommon: "#3cc6e6", rare: "#c768e8", legendary: "#e6b32e" };
const GLOW = { common: "#aac3e1", uncommon: "#46e1ff", rare: "#d66bff", legendary: "#ffcd50" };
const dflt = (look, r) => ({
  body: BODY[look][r], accent: (look === "flat" ? FLATEDGE : EDGE)[r], glow: GLOW[r],
  glowK: look === "flat" && r !== "uncommon" ? 0 : 1,
});

let saved = {};
try { saved = JSON.parse(localStorage.getItem("pc-playground") || "{}"); } catch (e) {}
const fresh = saved.v === 3;
// rare / legendary got new default designs: drop old saved overrides for those two tiers once
if (fresh && !saved.tiers2) { for (const lk of Object.keys(saved.colors || {})) { delete saved.colors[lk].rare; delete saved.colors[lk].legendary; } }
const dc = (o) => JSON.parse(JSON.stringify(o));
const initColors = () => { const c = {}; for (const lk of ["arcade", "flat", "premium", "classic"]) c[lk] = Object.assign({ all: {}, common: {}, uncommon: {}, rare: {}, legendary: {} }, dc(PRESET.colors[lk] || {})); return c; };
const state = { tab: "cards", look: fresh ? saved.look : PRESET.look, scope: "all", colors: fresh ? saved.colors : initColors(), opts: fresh ? saved.opts : Object.assign({ arcade: {}, flat: {}, premium: {}, classic: {} }, dc(PRESET.options)), back: fresh ? saved.back : PRESET.back, image: null };
for (const lk of Object.keys(state.colors)) { const c = state.colors[lk]; for (const t of ["rare", "legendary"]) if (!c[t]) c[t] = dc((PRESET.colors[lk] || {})[t] || {}); }
const oo = () => (state.opts[state.look] ||= {});
const EDGE_DEFAULT = { arcade: 0.62, flat: 0.5, premium: 0.26, classic: 0.5 };
const snapshot = () => JSON.stringify({ look: state.look, colors: state.colors, opts: state.opts, back: state.back });
const persist = () => { const o = document.getElementById("cfgout"); if (o) o.value = snapshot(); try { localStorage.setItem("pc-playground", JSON.stringify({ v: 3, tiers2: 1, look: state.look, colors: state.colors, opts: state.opts, back: state.back })); } catch (e) {} };
const lc = () => (state.colors[state.look] ||= { all: {}, common: {}, uncommon: {}, rare: {}, legendary: {} });
const resolve = (look, r) => { const c = (state.colors[look] ||= { all: {}, common: {}, uncommon: {}, rare: {}, legendary: {} }); return { ...c.all, ...c[r] }; };

function seg(el, items, cur, onPick) {
  el.innerHTML = "";
  items.forEach(([val, label]) => {
    const b = document.createElement("button"); b.textContent = label; b.className = cur === val ? "on" : "";
    b.onclick = () => onPick(val); el.append(b);
  });
}

function drawCards() {
  const track = $("track"); track.innerHTML = "";
  const look = state.look;
  cards.forEach((c, i) => {
    const slot = document.createElement("div"); slot.className = "slot";
    const colors = resolve(look, c.rarity);
    const data = state.image ? { ...c, image: state.image } : c;
    const res = resolve(look, c.rarity);
    const options = { ...oo(), ...(res.patK != null ? { patternK: res.patK } : {}), ...(res.patGlow != null ? { patternGlow: res.patGlow } : {}) };
    const el = renderCard(data, { index: i, total: cards.length, look, colors, options });
    el.onclick = () => playReveal(data, { index: i, total: cards.length, look, colors: resolve(look, c.rarity), options, backColor: state.back, gsap });
    slot.append(el); track.append(slot);
  });
  const slot = document.createElement("div"); slot.className = "slot";
  const holder = document.createElement("div"); holder.style.cssText = "width:min(72vw,320px)";
  holder.append(renderBack({ color: state.back })); slot.append(holder);
  const cap = document.createElement("div"); cap.className = "cap"; cap.textContent = "Card back"; slot.append(cap);
  track.append(slot);
}

function colorInput(label, value, onInput) {
  const l = document.createElement("label"); l.append(label);
  const i = document.createElement("input"); i.type = "color"; i.value = value; i.oninput = () => onInput(i.value); l.append(i); return l;
}

function drawPanel() {
  seg($("scope"), [["all", "All cards"], ["common", "Common"], ["uncommon", "Uncommon"], ["rare", "Rare"], ["legendary", "Legendary"]], state.scope, (v) => { state.scope = v; drawPanel(); });
  const ctl = $("ctl"); ctl.innerHTML = "";
  const look = state.look, sc = state.scope, r0 = sc === "all" ? "common" : sc;
  const cur = { ...dflt(look, r0), ...(sc === "all" ? lc().all : resolve(look, sc)) };
  const set = (k, v) => { lc()[sc][k] = v; persist(); drawCards(); };
  ctl.append(colorInput("Card colour", cur.body, (v) => set("body", v)));
  ctl.append(colorInput("Edge colour", cur.accent, (v) => set("accent", v)));
  ctl.append(colorInput("Glow colour", cur.glow, (v) => set("glow", v)));
  const gl = document.createElement("label"); gl.append("Glow strength");
  const rg = document.createElement("input"); rg.type = "range"; rg.min = 0; rg.max = 150; rg.value = Math.round(cur.glowK * 100);
  rg.oninput = () => set("glowK", rg.value / 100); gl.append(rg); ctl.append(gl);
  if (oo().pattern !== false) {
    const PKD = { common: 0.07, uncommon: 0.11, rare: 0.09, legendary: 0.09 };
    const mk = (min, max, val, fn) => { const r = document.createElement("input"); r.type = "range"; r.min = min; r.max = max; r.value = val; r.oninput = () => fn(+r.value / 100); return r; };
    ctl.append(grp("Icon visibility", mk(0, 40, Math.round((cur.patK ?? PKD[r0]) * 100), (v) => set("patK", v))));
    ctl.append(grp("Icon glow", mk(0, 100, Math.round((cur.patGlow ?? 0) * 100), (v) => set("patGlow", v))));
  }
  const rs = document.createElement("button"); rs.className = "btn"; rs.textContent = sc === "all" ? "Reset this look to default" : "Reset " + sc + " to default";
  rs.onclick = () => { if (sc === "all") state.colors[look] = Object.assign({ all: {}, common: {}, uncommon: {}, rare: {}, legendary: {} }, dc((PRESET.colors || {})[look] || {})); else lc()[sc] = dc(((PRESET.colors || {})[look] || {})[sc] || {}); persist(); drawCards(); drawPanel(); };
  ctl.append(rs);
  const sep = document.createElement("div"); sep.className = "sep"; ctl.append(sep);
  ctl.append(colorInput("Back colour", state.back, (v) => { state.back = v; persist(); drawCards(); }));
}

function ratioText(w, h) {
  const r = w / h; let best = null;
  for (let b = 1; b <= 10; b++) { const a = Math.round(r * b); if (a && Math.abs(a / b - r) / r < 0.03) { best = [a, b]; break; } }
  return r.toFixed(2) + " : 1" + (best ? "  (about " + best[0] + ":" + best[1] + ")" : "");
}
function artSize(look, o) {
  const el = renderCard(cards[1], { look, options: { ...o, kindShow: true } });
  el.style.cssText += ";position:fixed;left:-9999px;top:0;--pc-w:750px"; document.body.append(el);
  const a = el.querySelector(".pc2-art,.pcf-art,.pc-art").getBoundingClientRect(); el.remove();
  return [Math.round(a.width), Math.round(a.height)];
}
function showArtInfo(box) {
  const o = oo(), look = state.look;
  const [w0, h0] = artSize(look, { ...o, artInset: 0 }), [w, h] = artSize(look, o);
  box.innerHTML = (o.artInset ? `<b>${o.artInset} px</b> on each side.<br>` : "Default width.<br>") +
    `Image now: ratio ${ratioText(w, h)}<br>Recommended <b>${w} x ${h} px</b> (2x: ${w * 2} x ${h * 2})<br>` +
    (o.artInset ? `Original: ${w0} x ${h0} px, ratio ${ratioText(w0, h0)}` : "Sizes are for a 750 px wide (300 dpi print) card.");
}
const TITLE_FONTS = ["Bebas Neue", "Anton", "Oswald"];
const BODY_FONTS = ["Barlow Condensed", "Roboto Condensed", "Oswald"];
const COST_ICONS = [["none", "None"], ["bolt", "Bolt"], ["fire", "Fire"], ["coin", "Coins"], ["gem", "Gem"], ["stars", "Stars"]];
function grp(label, node) { const g = document.createElement("div"); g.className = "grp"; const sp = document.createElement("span"); sp.textContent = label; g.append(sp, node); return g; }
function mini(items, cur, onPick) { const d = document.createElement("div"); d.className = "seg sm"; seg(d, items, cur, onPick); return d; }
function drawOpts() {
  const box = $("opts"); box.innerHTML = ""; const o = oo(), look = state.look;
  const upd = (k, v) => { if (v === undefined) delete o[k]; else o[k] = v; persist(); drawCards(); drawOpts(); };
  const onoff = (cur, key, on = true) => mini([[true, "On"], [false, "Off"]], !!cur, (v) => upd(key, v));
  box.append(grp("Cost badge", onoff(o.cost, "cost")));
  if (o.cost) {
    box.append(grp("Cost icon", mini(COST_ICONS, o.costIcon || "bolt", (v) => upd("costIcon", v))));
    box.append(grp("Cost colour", mini([["rarity", "Rarity"], ["neutral", "Neutral"]], o.costColor || "rarity", (v) => upd("costColor", v === "rarity" ? undefined : v))));
    box.append(grp("Cost shape", mini([["ring", "Ring"], ["orb", "3D circle"]], o.costShape || "ring", (v) => upd("costShape", v === "ring" ? undefined : v))));
    const cs = document.createElement("input"); cs.type = "range"; cs.min = 60; cs.max = 160; cs.value = Math.round((o.costSize ?? 1) * 100);
    cs.oninput = () => { o.costSize = cs.value / 100; persist(); drawCards(); };
    box.append(grp("Cost size", cs));
    box.append(grp("Holo on cost", mini([["off", "Off"], ["on", "On"]], o.costHolo ? "on" : "off", (v) => upd("costHolo", v === "on" ? true : undefined))));
    box.append(grp("Cost position", mini([["in-right", "Inside right"], ["in-left", "Inside left"], ["out-right", "Corner right"], ["out-left", "Corner left"]], o.costPos || "in-right", (v) => upd("costPos", v === "in-right" ? undefined : v))));
  }
  box.append(grp("Icon over image", onoff(o.iconOverImage, "iconOverImage")));
  if (state.look === "flat") {
    const tb = document.createElement("input"); tb.type = "range"; tb.min = 0; tb.max = 100; tb.value = Math.round((o.titleBar ?? 0) * 100);
    tb.oninput = () => { o.titleBar = tb.value / 100; persist(); drawCards(); };
    box.append(grp("Title bar strength", tb));
    if (o.titleBar != null || o.titleLine) box.append(grp("Holo on title bar", mini([["on", "On"], ["off", "Off"]], o.titleHolo === false ? "off" : "on", (v) => upd("titleHolo", v === "off" ? false : undefined))));
    box.append(grp("Title bar outline", mini([["off", "Off"], ["on", "Rarity"]], o.titleLine ? "on" : "off", (v) => upd("titleLine", v === "on" ? true : undefined))));
  }
  box.append(grp("Image outline", mini([["default", "Look default"], ["off", "Neutral"], ["thin", "Rarity thin"], ["thick", "Rarity thick"]], o.artLine || "default", (v) => upd("artLine", v === "default" ? undefined : v))));
  const sep = document.createElement("div"); sep.className = "sep"; box.append(sep);
  box.append(grp("Power type", mini([[true, "Show"], [false, "Hide"]], o.kindShow !== false, (v) => upd("kindShow", v ? undefined : false))));
  if (o.kindShow !== false) {
    box.append(grp("Type shape", mini([["default", "Look default"], ["ribbon", "Ribbon"], ["plate", "Plate"], ["pill", "Pill"]], o.kindShape || "default", (v) => upd("kindShape", v === "default" ? undefined : v))));
    box.append(grp("Type colour", mini([["default", "Look default"], ["fill", "Rarity fill"], ["outline", "Rarity outline"], ["neutral", "Neutral"]], o.kindColor || "default", (v) => upd("kindColor", v === "default" ? undefined : v))));
  }
  const sep2 = document.createElement("div"); sep2.className = "sep"; box.append(sep2);
  box.append(grp("Texture", mini([["none", "None"], ["stone", "Stone"], ["granite", "Granite"], ["sandstone", "Sandstone"], ["rock", "Rough rock"]], o.texture || "none", (v) => upd("texture", v === "none" ? undefined : v))));
  if (o.texture) { const tk = document.createElement("input"); tk.type = "range"; tk.min = 0; tk.max = 100; tk.value = Math.round((o.textureK ?? 0.3) * 100); tk.oninput = () => { o.textureK = tk.value / 100; persist(); drawCards(); }; box.append(grp("Texture visibility", tk)); }
  box.append(grp("Scattered icons", mini([[true, "On"], [false, "Off"]], o.pattern !== false, (v) => upd("pattern", v ? undefined : false))));
  if (o.pattern !== false) {
    box.append(grp("Icon shape", mini([["card", "Card icon"], ["dart", "Dart"], ["dartboard", "Dartboard"], ["bullseye", "Bullseye"], ["mix", "Mixed"]], o.patternIcon || "card", (v) => upd("patternIcon", v === "card" ? undefined : v))));
    if (o.patternIcon === "mix") { const sh = document.createElement("button"); sh.className = "btn"; sh.textContent = "Reshuffle"; sh.onclick = () => { o.patternSeed = (o.patternSeed || 0) + 1; persist(); drawCards(); }; box.append(sh); }
    box.append(grp("Icon colour", mini([["neutral", "Neutral"], ["rarity", "Rarity"]], o.patternColor || "neutral", (v) => upd("patternColor", v === "neutral" ? undefined : v))));
  }
  const sepT = document.createElement("div"); sepT.className = "sep"; box.append(sepT);
  box.append(grp("Rarity line", mini([[true, "Show"], [false, "Hide"]], o.showRarity !== false, (v) => upd("showRarity", v ? undefined : false))));
  box.append(grp("Card numbers", onoff(o.showNumber, "showNumber")));
  box.append(grp("Title font", mini(TITLE_FONTS.map((f) => [f, f]), o.fontTitle || TITLE_FONTS[0], (v) => upd("fontTitle", v === TITLE_FONTS[0] ? undefined : v))));
  box.append(grp("Body font", mini(BODY_FONTS.map((f) => [f, f]), o.fontBody || BODY_FONTS[0], (v) => upd("fontBody", v === BODY_FONTS[0] ? undefined : v))));
  const sep3 = document.createElement("div"); sep3.className = "sep"; box.append(sep3);
  const rg = document.createElement("input"); rg.type = "range"; rg.min = 0; rg.max = 120; rg.value = Math.round((o.edgeW ?? EDGE_DEFAULT[look]) * 100);
  rg.oninput = () => { o.edgeW = rg.value / 100; persist(); drawCards(); };
  box.append(grp("Card outline width", rg));
  const ai = document.createElement("input"); ai.type = "range"; ai.min = 0; ai.max = 80; ai.step = 2; ai.value = o.artInset || 0;
  const info = document.createElement("div"); info.id = "artinfo"; info.className = "artinfo";
  ai.oninput = () => { o.artInset = +ai.value || undefined; persist(); drawCards(); showArtInfo(info); };
  const ad = document.createElement("input"); ad.type = "range"; ad.min = 0; ad.max = 40; ad.step = 1; ad.value = o.artDrop || 0;
  ad.oninput = () => { o.artDrop = +ad.value || undefined; persist(); drawCards(); };
  box.append(grp("Move image lower", ad));
  const g = grp("Space beside image", ai); g.append(info); box.append(g); showArtInfo(info);
  const rs = document.createElement("button"); rs.className = "btn"; rs.textContent = "Reset options to default";
  rs.onclick = () => { state.opts[look] = dc((PRESET.options || {})[look] || {}); persist(); drawCards(); drawOpts(); }; box.append(rs);
}

// ---------------------------------------------------------------- specs / notes tab
async function measure() {
  await document.fonts.ready;
  const out = {};
  for (const look of ["arcade", "flat", "premium", "classic"]) {
    const el = renderCard(cards[1], { look, options: { kindShow: true } });
    el.style.cssText += ";position:fixed;left:-9999px;top:0;--pc-w:750px";
    document.body.append(el);
    const r = el.getBoundingClientRect(), a = el.querySelector(".pc2-art,.pcf-art,.pc-art").getBoundingClientRect();
    const k = el.querySelector(".pc2-kind,.pcf-kind,.pc-kind").getBoundingClientRect();
    const f = el.querySelector(".pc2-effect,.pcf-effect,.pc-effect");
    out[look] = { w: Math.round(a.width), h: Math.round(a.height), x: Math.round(a.left - r.left), y: Math.round(a.top - r.top), over: look === "classic" ? 0 : Math.max(0, Math.round(a.bottom - k.top)) };
    out.eff = parseFloat(getComputedStyle(f).fontSize);
    out.base = parseFloat(getComputedStyle(el).fontSize);
    el.remove();
  }
  return out;
}
const NAMES = { arcade: "Arcade", flat: "Flat", premium: "Premium", classic: "Classic" };
function specData(m) {
  const px = (v) => Math.round(v * 320 / 750);
  return [
    { h: "Card size", p: ["Every card is a fixed 5:7 portrait rectangle (ratio 0.714, the same as a standard poker / trading-card: 63.5 x 88.9 mm, 2.5 x 3.5 in). Everything inside scales with the card width, so one card can be shown at any size."],
      t: { head: ["", "Size"], rows: [
        ["On screen, default", "320 px wide x 448 px tall (CSS: min(72vw, 320px))"],
        ["On screen, comfortable range", "260 - 400 px wide. Below about 180 px the small text gets hard to read."],
        ["Reveal animation", "up to 66% of the screen height"],
        ["Print, 300 dpi", "750 x 1050 px (63.5 x 88.9 mm)"],
        ["Print, with 3 mm bleed", "821 x 1121 px (69.5 x 94.9 mm); extend the edge colour into the bleed"],
        ["Print, 600 dpi", "1500 x 2100 px"],
        ["Corner radius", "5% of the width (about 3.2 mm printed)"],
        ["Safe margin for print", "keep text and the cost badge at least 3 mm (36 px at 300 dpi) from the cut edge. 'Inside' cost positions already do."],
      ] } },
    { h: "Fonts", p: ["All text sizes are in em, relative to the card width divided by 22 (at 320 px that is 14.5 px, at 750 px it is 34 px). Fonts are free (SIL Open Font License) and bundled in src/fonts/. Title and body font can be changed in the options (Bebas Neue / Anton / Oswald and Barlow Condensed / Roboto Condensed / Oswald)."],
      t: { head: ["Use", "Default font", "Size (em)", "At 320 px", "At 750 px"], rows: [
        ["Card title", "Bebas Neue 400", "1.9 - 1.95", px(1.95 * m.base) + " px", Math.round(1.95 * m.base) + " px"],
        ["Power text", "Barlow Condensed 700", "1.42", px(m.eff) + " px", Math.round(m.eff) + " px"],
        ["WHEN / LIMIT lines", "Barlow Condensed 600-700", "1.12", px(1.12 * m.base) + " px", Math.round(1.12 * m.base) + " px"],
        ["Power type badge", "Barlow Condensed 700, spaced", "0.86 - 1.1", px(0.9 * m.base) + " px", Math.round(0.9 * m.base) + " px"],
        ["Footer (rarity)", "Barlow Condensed 700, spaced", "0.8", px(0.8 * m.base) + " px", Math.round(0.8 * m.base) + " px"],
      ] } },
    { h: "Artwork (image inside the card)", p: ["The picture fills the art window and is cropped to fit (centred, no stretching), so use an image with the same shape as the window or a bit larger. The sizes below are the visible window on a 750 x 1050 card (300 dpi print). Use that size for print, and 2x for sharp screens on phones."],
      t: { head: ["Look", "Art window at 750 px", "Ratio", "Recommended image", "Offset from card edge"], rows: ["arcade", "flat", "premium", "classic"].map((l) => {
        const a = m[l]; return [NAMES[l], a.w + " x " + a.h + " px", (a.w / a.h).toFixed(2) + " : 1", a.w + " x " + a.h + " px (2x: " + a.w * 2 + " x " + a.h * 2 + ")", "left " + a.x + " px, top " + a.y + " px"];
      }) } },
    { p: ["Formats: PNG, JPG or WebP. For web use keep each image under about 300 KB (WebP or JPG at 80%).",
      "Keep the subject away from the edges. The power type badge covers the bottom of the picture (about " + Math.max(m.arcade.over, m.flat.over, m.premium.over) + " px of 1050 on Arcade / Flat / Premium), and with 'Icon over image' on, the middle of the picture is covered by the icon.",
      "Image outline (rarity colour) is drawn around the window, not over the picture, so it never hides artwork."] },
    { h: "Options and card data", p: ["Card fields: name, rarity (common / uncommon / rare / legendary), kind (REPLAY / GAMBLE / RESTRICT or any short word), icon, cost (number), effect, when (written without the word Play, it is added automatically), limit, board (even / odd / double / triple, optional), image (optional URL)."],
      ul: ["Cost badge: default position is inside the card (top right) so it prints safely; 'Corner' positions hang over the edge like on screen.",
        "Card numbers (01 / 10) are hidden by default; turn them on in the options.",
        "Colours: card, edge and glow can be set for all cards or for one rarity. The card back has its own colour.",
        "Settings made on this page are saved in your browser only."] },
  ];
}
function specsHtml(d) {
  const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return d.map((s) => (s.h ? `<h2>${esc(s.h)}</h2>` : "") + (s.p || []).map((p) => `<p>${esc(p)}</p>`).join("") +
    (s.t ? `<table><tr>${s.t.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${s.t.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>` : "") +
    (s.ul ? `<ul>${s.ul.map((u) => `<li>${esc(u)}</li>`).join("")}</ul>` : "")).join("");
}
function specsMd(d) {
  return "# Power card specifications\n\n" + d.map((s) => (s.h ? `## ${s.h}\n\n` : "") + (s.p || []).map((p) => p + "\n\n").join("") +
    (s.t ? `| ${s.t.head.join(" | ")} |\n|${s.t.head.map(() => "---").join("|")}|\n${s.t.rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n\n` : "") +
    (s.ul ? s.ul.map((u) => `- ${u}`).join("\n") + "\n\n" : "")).join("");
}
let specsDone = false;
async function drawSpecs() {
  if (specsDone) return; specsDone = true;
  const d = specData(await measure());
  const box = $("specs"); box.innerHTML = '<h2 style="margin-top:6px">Power card specifications</h2>' + specsHtml(d) ;
  window.__specsMd = specsMd(d);
}

function render() {
  seg($("tabs"), [["cards", "Cards"], ["specs", "Specs & notes"]], state.tab, (v) => { state.tab = v; render(); });
  const sp = state.tab === "specs";
  ["view", "tonenote", "track", "panel", "hint"].forEach((id) => ($(id).hidden = sp));
  $("specs").hidden = !sp;
  if (sp) { drawSpecs(); return; }
  seg($("view"), LOOKS, state.look, (v) => { state.look = v; state.scope = "all"; persist(); render(); });
  const note = $("tonenote");
  note.innerHTML = 'Art slot takes any image. <label style="text-decoration:underline;cursor:pointer">Try your own picture<input id="up" type="file" accept="image/*" hidden></label> (nothing is uploaded)';
  $("up").onchange = (e) => { const f = e.target.files[0]; if (f) { state.image = URL.createObjectURL(f); render(); } };
  if (state.image) { note.innerHTML += ' · <a href="#" id="noimg" style="color:inherit">remove picture</a>'; $("noimg").onclick = (e) => { e.preventDefault(); state.image = null; render(); }; }
  drawCards(); drawPanel(); drawOpts();
  $("track").scrollTo({ left: 0 });
}
$("cfgout").value = snapshot();
$("cfgload").onclick = () => {
  try {
    const d = JSON.parse($("cfgin").value);
    state.look = d.look || state.look; state.colors = d.colors || {}; state.opts = d.opts || {}; state.back = d.back || state.back;
    persist(); render();
  } catch (e) { $("cfgin").value = ""; $("cfgin").placeholder = "That doesn't look like settings, try again"; }
};
render();
attachTilt();

const msg = $("msg"), btn = $("gyro");
const gyro = createGyro({
  onChange: (on) => { btn.classList.toggle("on", on); btn.textContent = on ? "Motion tilt: on" : "Enable motion tilt"; },
  onMessage: (t) => { msg.textContent = t; msg.hidden = !t; },
});
btn.hidden = !gyro.supported;
btn.onclick = () => gyro.toggle();
