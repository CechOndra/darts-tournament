// Optional reveal animation: card rises from the bottom, spins with a wobble, lands face-up (holo/gyro work while
// it is on screen), holds, then poofs into particles. Needs GSAP (https://gsap.com) — pass it in or load it globally.
import { renderCard, renderBack, PRESET } from "./power-card.js";
import { burst } from "./fx.js";
import { svg } from "./icons.js";

const TIER = {
  common:   { spins: 1, spinTime: 1.8, sparks: 40,  glow: "170,195,225" },
  uncommon: { spins: 2, spinTime: 2.2, sparks: 70,  glow: "70,225,255" },
  rare:     { spins: 3, spinTime: 2.8, sparks: 120, glow: "214,107,255" },
  legendary:{ spins: 4, spinTime: 3.2, sparks: 200, glow: "255,205,80" },
};

let ui = null;
function ensureStage() {
  if (ui) return ui;
  const stage = document.createElement("div");
  stage.className = "pc-stage"; stage.hidden = true;
  stage.innerHTML = `
    <div class="pc-glow"></div>
    <div class="pc-wrap"><div class="pc-spin">
      <div class="pc-face pc-back"></div>
      <div class="pc-face pc-front"></div>
    </div></div>
    <canvas class="pc-fx"></canvas>
    <div class="pc-stage-hint">TAP TO CLOSE THE CARD</div>`;
  document.body.appendChild(stage);
  ui = { stage, wrap: stage.querySelector(".pc-wrap"), spin: stage.querySelector(".pc-spin"), glow: stage.querySelector(".pc-glow"),
         fx: stage.querySelector(".pc-fx"), front: stage.querySelector(".pc-front"), backFace: stage.querySelector(".pc-back"), tl: null };
  return ui;
}

const WEIGHTS = { common: 45, uncommon: 30, rare: 17, legendary: 8 };
function pickFrom(pool, weights) {
  const w = weights || WEIGHTS, tot = pool.reduce((a, c) => a + (w[c.rarity] ?? 10), 0);
  let x = Math.random() * tot;
  for (const c of pool) { x -= w[c.rarity] ?? 10; if (x < 0) return c; }
  return pool[0];
}

/**
 * playReveal(cardData, { index, total, hold = 3.6, gsap, onDone, look, colors, options, backColor,
 *                        anim = "reveal" | "case" | "pack", fx = "sparks"..., fxK = 1, pool, weights, styleFor })
 * anim "case": CS2-style horizontal roulette strip that lands on the card (pool = cards that fill the strip, weights = odds).
 * anim "pack": a foil booster pack shakes, tears open and the card comes out.
 * fx / fxK: particle effect and intensity (fx "none" or fxK 0 = no particles). styleFor(card) -> { colors, options } styles the strip cards.
 * Once the card has landed, a tap closes it; earlier taps are ignored. Returns { kill() }.
 */
export function playReveal(card, { index = 0, total = 1, hold = 3.6, gsap = globalThis.gsap, onDone, look = "flat", colors, options, backColor,
    anim = PRESET.draw?.anim ?? "reveal", fx = PRESET.draw?.fx ?? "sparks", fxK = PRESET.draw?.fxK ?? 1, smoke = true, pool, weights, styleFor } = {}) {
  if (!gsap) throw new Error("playReveal needs GSAP: load it globally or pass { gsap }.");
  const u = ensureStage(), T = TIER[card.rarity] || TIER.common;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  u.tl && u.tl.kill();
  u.extra && u.extra.remove(); u.extra = null;
  let downAt = null;
  u.stage.onpointerdown = (e) => { downAt = [e.clientX, e.clientY]; };
  const dragged = (e) => !!downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 10;
  const hint = u.stage.querySelector(".pc-stage-hint");
  hint.style.visibility = "hidden";
  const bang = (x, y, r, k = 1) => burst(u.fx, x, y, r, T.glow, { effect: fx, tier: card.rarity, k: fxK * k, smoke });

  const h = Math.min(innerHeight * 0.66, innerWidth * 0.84 * 1.4), w = h / 1.4;
  u.wrap.style.width = w + "px"; u.wrap.style.height = h + "px";
  const big = renderCard(card, { index, total, look, colors, options });
  u.backFace.className = "pc-face pc-back pc-back-v2";
  u.backFace.replaceChildren(renderBack({ color: backColor || PRESET.back || "#17488f" }));
  big.style.setProperty("--pc-w", w + "px");
  u.front.replaceChildren(big);
  u.glow.style.background = `radial-gradient(circle,rgba(${T.glow},.7) 0%,rgba(${T.glow},.25) 40%,transparent 70%)`;
  u.fx.getContext("2d").clearRect(0, 0, u.fx.width, u.fx.height);
  u.stage.hidden = false;
  const bigGlow = card.rarity === "legendary" ? 2.4 : card.rarity === "rare" ? 2 : 1.5;
  gsap.set(u.wrap, { x: 0, y: innerHeight * 0.75, scale: 0.8, rotationZ: 0, opacity: 1, filter: "blur(0px)", pointerEvents: "none" });
  gsap.set(u.spin, { rotationY: 0 }); gsap.set(u.glow, { opacity: 0, scale: 1 }); gsap.set(u.stage, { opacity: 1 });

  const tl = (u.tl = gsap.timeline({ onComplete: () => { u.stage.hidden = true; u.extra && u.extra.remove(); u.extra = null; onDone && onDone(); } }));
  const glowPulse = (at) => tl.fromTo(u.glow, { opacity: (card.rarity === "rare" || card.rarity === "legendary") ? 1 : 0.8, scale: 0.7 }, { opacity: 0, scale: bigGlow, duration: 1.4, ease: "power2.out" }, at);
  const mk = (cls, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; u.stage.insertBefore(d, u.fx); u.extra = d; return d; };

  if (reduced) {                                                // no spin / particles
    gsap.set(u.spin, { rotationY: 180 }); gsap.set(u.wrap, { y: 0, scale: 1 });
    tl.from(u.stage, { opacity: 0, duration: 0.2 }).set(u.wrap, { pointerEvents: "auto" }).set(hint, { visibility: "visible" }).addLabel("landedUp").to({}, { duration: hold })
      .addLabel("poof").to(u.stage, { opacity: 0, duration: 0.3 });
    u.stage.onclick = (e) => { if (!dragged(e) && tl.time() >= tl.labels.landedUp && tl.time() < tl.labels.poof - 0.05) tl.seek(tl.labels.poof - 0.02, false); };
    return { kill() { tl.kill(); u.stage.hidden = true; } };
  }

  if (anim === "case") {
    // ---------- CS2-style case opening: a strip of cards scrolls past a marker and slows down onto the card ----------
    const cw = Math.min(190, innerWidth * 0.36), gap = Math.max(8, cw * 0.06), N = 40, win = 31;
    const src = (pool && pool.length ? pool : [card]);
    const strip = mk("pc-strip"), track = document.createElement("div"); track.className = "pc-strip-track";
    strip.append(track, Object.assign(document.createElement("div"), { className: "pc-marker" }));
    strip.style.height = cw * 1.4 + 28 + "px";
    for (let i = 0; i < N; i++) {
      const c = i === win ? card : pickFrom(src, weights);
      const st = i === win ? { colors, options } : (styleFor ? styleFor(c) : {});
      const el = renderCard(c, { index: 0, total: 1, look, ...st });
      el.style.setProperty("--pc-w", cw + "px"); el.classList.add("pc-strip-card");
      const slot = document.createElement("div"); slot.className = "pc-strip-item"; slot.style.cssText = `width:${cw}px;height:${cw * 1.4}px;margin-right:${gap}px`;
      slot.append(el); track.append(slot);
    }
    const cx0 = innerWidth / 2, off = (Math.random() - 0.5) * cw * 0.6, target = cx0 - (win * (cw + gap) + cw / 2 + off);
    gsap.set(u.wrap, { opacity: 0, y: 0, scale: 0.7 }); gsap.set(u.spin, { rotationY: 180 });
    gsap.set(track, { x: cx0 - cw * 0.5 });
    const winEl = track.children[win];
    tl.from(u.stage, { opacity: 0, duration: 0.25 })
      .from(strip, { opacity: 0, scale: 0.92, duration: 0.4, ease: "power2.out" }, 0)
      .to(track, { x: target, duration: 6.2, ease: "power4.out" }, 0.45)
      .addLabel("landed")
      .to(winEl, { scale: 1.1, duration: 0.25, ease: "power2.out" }, "landed")
      .call(() => { const r = winEl.getBoundingClientRect(); bang(r.left + r.width / 2, r.top + r.height / 2, r.width * 0.7, 0.8); }, null, "landed")
      .to(strip, { opacity: 0, scale: 1.08, duration: 0.45, ease: "power2.in" }, "landed+=0.95")
      .to(u.wrap, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.5)" }, "landed+=1.05");
    glowPulse("landed+=1.05");
    tl.set(u.wrap, { pointerEvents: "auto" });
  } else if (anim === "pack") {
    // ---------- booster pack: shake, tear the top off, card slides out and flips ----------
    const pw = w * 0.8, ph = pw * 1.55, back = backColor || PRESET.back || "#17488f";
    const pack = mk("pc-pack"); pack.style.cssText = `width:${pw}px;height:${ph}px;--pk:${back}`;
    const zig = (y0, up) => { const pts = []; for (let i = 0; i <= 20; i++) pts.push(`${i * 5}% ${y0 + (i % 2 ? (up ? -1.4 : 1.4) : 0)}%`); return pts; };
    const topClip = `polygon(0 0,100% 0,${zig(11, false).reverse().join(",")})`, bodyClip = `polygon(${zig(11, false).join(",")},100% 100%,0 100%)`;
    const face = `<i class="pc-pack-ring"></i><b>POWER<br>CARD</b><em>PACK</em><s></s>`;
    pack.innerHTML = `<div class="pc-pack-body" style="clip-path:${bodyClip}">${face}</div><div class="pc-pack-top" style="clip-path:${topClip}">${face}</div>`;
    const topEl = pack.querySelector(".pc-pack-top"), bodyEl = pack.querySelector(".pc-pack-body");
    const shake = 3 + (["common", "uncommon", "rare", "legendary"].indexOf(card.rarity)) * 2.2;
    gsap.set(u.wrap, { opacity: 0, y: ph * 0.1, scale: 0.55 });
    gsap.set(pack, { y: innerHeight * 0.7, scale: 0.8, rotationZ: 0 });
    tl.from(u.stage, { opacity: 0, duration: 0.25 })
      .to(pack, { y: 0, scale: 1, duration: 0.8, ease: "power3.out" }, 0)
      .to(pack, { keyframes: { rotationZ: [0, -shake, shake, -shake * 1.4, shake * 1.4, -shake * 1.8, shake * 1.8, -shake * 2.2, shake * 2.2, 0], ease: "none" }, duration: 1.5 }, 0.9)
      .to(pack, { scale: 1.06, duration: 1.5, ease: "power2.in" }, 0.9)
      .to(u.glow, { opacity: 0.9, scale: 1.2, duration: 1.5, ease: "power2.in" }, 0.9)
      .addLabel("tear")
      .to(topEl, { x: pw * 0.55, y: -ph * 0.75, rotationZ: 38, opacity: 0, duration: 0.55, ease: "power2.in" }, "tear")
      .call(() => { const r = pack.getBoundingClientRect(); bang(r.left + r.width / 2, r.top + r.height * 0.12, pw * 0.7); }, null, "tear")
      .to(u.wrap, { opacity: 1, duration: 0.15 }, "tear+=0.05")
      .to(u.wrap, { y: 0, scale: 1, duration: 1.0, ease: "power3.out" }, "tear+=0.1")
      .to(u.spin, { rotationY: 180 + 360 * Math.max(0, T.spins - 1), duration: 1.3 + T.spins * 0.2, ease: "power3.inOut" }, "tear+=0.45")
      .to(bodyEl, { y: ph * 0.9, opacity: 0, duration: 0.8, ease: "power2.in" }, "tear+=0.35")
      .to(u.glow, { opacity: 0, scale: bigGlow, duration: 1.4, ease: "power2.out" }, "tear+=0.1")
      .set(u.wrap, { pointerEvents: "auto" }, "tear+=1.9");
    tl.to({}, { duration: 0.01 });
  } else {
    // ---------- classic reveal: rise, spin with a wobble, land ----------
    tl.from(u.stage, { opacity: 0, duration: 0.25 })
      .to(u.wrap, { y: 0, scale: 1, duration: 1.1, ease: "power3.out" }, 0)
      .to(u.spin, { rotationY: 180 + 360 * T.spins, duration: T.spinTime, ease: "power3.inOut" }, 0.55)
      .to(u.wrap, { keyframes: { rotationZ: [0, -10, 9, -7, 5, -3, 0], ease: "sine.inOut" }, duration: T.spinTime }, 0.55)
      .to(u.wrap, { scale: 1.07, duration: 0.18, ease: "power2.out" }, ">-0.1")
      .to(u.wrap, { scale: 1, duration: 0.5, ease: "elastic.out(1,0.5)" }, ">");
    glowPulse(">-0.5");
    tl.set(u.wrap, { pointerEvents: "auto" });
  }
  // ---------- shared ending: hold, then poof ----------
  tl.set(hint, { visibility: "visible" })
    .addLabel("landedUp")
    .to({}, { duration: hold })
    .addLabel("poof")
    .set(u.wrap, { pointerEvents: "none" })
    .call(() => { const r = u.wrap.getBoundingClientRect(); bang(r.left + r.width / 2, r.top + r.height / 2, r.width * 0.55); })
    .to(u.wrap, { scale: 1.18, opacity: 0, filter: "blur(10px)", duration: 0.28, ease: "power2.in" }, "poof")
    .to(u.stage, { opacity: 0, duration: 0.5 }, "poof+=1.2");
  u.stage.onclick = (e) => { if (!dragged(e) && tl.time() >= tl.labels.landedUp && tl.time() < tl.labels.poof - 0.05) tl.seek(tl.labels.poof - 0.02, false); };
  return { kill() { tl.kill(); u.stage.hidden = true; u.extra && u.extra.remove(); u.extra = null; } };
}
