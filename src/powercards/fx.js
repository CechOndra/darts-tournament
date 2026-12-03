// Particle / screen effects for the reveal animations. No dependencies. Everything is drawn on one full-screen canvas.
// burst(canvas, cx, cy, radius, "r,g,b", { effect, tier, k })  -> plays once, clears itself.
// effect: sparks | fire | confetti | pixels | stars | lightning | rings | mix | none.   k: intensity (1 = normal, 0 = off).
// The smoke puff is its own switch (smoke), on top of any effect; higher tiers only get a few more particles.
export const FX_LIST = [["sparks", "Sparks"], ["fire", "Fire"], ["confetti", "Confetti"], ["pixels", "Pixels"], ["stars", "Stars"], ["lightning", "Lightning"], ["rings", "Shockwave"], ["mix", "Mix"], ["none", "None"]];
const TIER = { common: 0.6, uncommon: 1, rare: 1.8, legendary: 3 };
const R = (a, b) => a + Math.random() * (b - a);
const TAU = 6.283;

/** The smoke cloud the card vanishes in. */
function puff(cx, cy, rad, rgb, ps) {
  for (let i = 0; i < 45; i++) { const a = R(0, TAU), r = Math.sqrt(Math.random()) * rad * 0.7, v = R(40, 220);
    ps.push({ k: "smoke", t: 0, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 1.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, size: R(rad * 0.18, rad * 0.4), grow: R(1.2, 2.2), life: R(0.7, 1.3), tint: Math.random() > 0.7 }); }
}

function gen(effect, cx, cy, rad, rgb, n, ps) {
  const add = (o) => ps.push({ t: -(o.delay || 0), ...o });
  if (effect === "sparks") {
    for (let i = 0; i < 70 * n; i++) { const a = R(0, TAU), v = R(150, 680);
      add({ k: "spark", x: cx + R(-rad, rad) * 0.5, y: cy + R(-rad, rad) * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, size: R(1.5, 4.5), life: R(0.6, 1.5) }); }
  } else if (effect === "fire") {
    for (let i = 0; i < Math.min(60 * n, 120); i++) { const a = R(0, TAU), r = Math.sqrt(Math.random()) * rad * 0.9;
      add({ k: "flame", x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 1.2 + rad * 0.2, vx: R(-40, 40), vy: -R(90, 320), size: R(rad * 0.08, rad * 0.2), life: R(0.7, 1.7), delay: R(0, 0.35) }); }
    for (let i = 0; i < 40 * n; i++) add({ k: "spark", x: cx + R(-rad, rad) * 0.8, y: cy + R(0, rad), vx: R(-60, 60), vy: -R(200, 600), size: R(1.5, 3.5), life: R(0.8, 1.8), rgb: "255,190,60", g: 120 });
  } else if (effect === "confetti") {
    for (let i = 0; i < 90 * n; i++) { const a = R(-2.6, -0.5), v = R(300, 900);
      add({ k: "conf", x: cx + R(-rad, rad) * 0.5, y: cy + R(-rad, rad) * 0.2, vx: Math.cos(a) * v * R(0.4, 1), vy: Math.sin(a) * v, w: R(6, 13), h: R(4, 8), rot: R(0, TAU), vr: R(-9, 9), hue: R(0, 360), life: R(1.8, 3.0) }); }
  } else if (effect === "pixels") {
    const px = Math.max(5, Math.round(rad / 22)), pal = [rgb, "255,255,255", "255,214,110", rgb];
    for (let i = 0; i < 100 * n; i++) { const a = R(0, TAU), v = R(120, 640);
      add({ k: "pix", x: cx + R(-rad, rad) * 0.6, y: cy + R(-rad, rad) * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, px, c: pal[Math.floor(R(0, pal.length))], life: R(0.8, 1.7) }); }
  } else if (effect === "stars") {
    for (let i = 0; i < 40 * n; i++) { const a = R(0, TAU), v = R(40, 360), s = R(rad * 0.04, rad * 0.14);
      add({ k: "star", x: cx + R(-rad, rad) * 0.6, y: cy + R(-rad, rad) * 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, size: s, rot: R(0, 1), c: Math.random() > 0.5 ? "255,246,200" : rgb, life: R(0.9, 1.9) }); }
  } else if (effect === "lightning") {
    for (let i = 0; i < 6 * n; i++) add({ k: "bolt", x: cx, y: cy, a: R(0, TAU), len: rad * R(1.2, 2.4), life: R(0.35, 0.7), seed: Math.random(), delay: R(0, 0.3) });
  } else if (effect === "rings") {
    for (let i = 0; i < Math.max(1, Math.round(1.4 * n)); i++) add({ k: "ring", x: cx, y: cy, r0: rad * 0.45, r1: rad * R(2.0, 3.2), life: 0.9, delay: i * 0.16, w: R(3, 8) });
  }
}

export function burst(fx, cx, cy, rad, rgb, { effect = "sparks", tier = "common", k = 1, smoke = true } = {}) {
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  fx.width = innerWidth * dpr; fx.height = innerHeight * dpr;
  const ctx = fx.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const extra = effect !== "none" && k > 0;
  if (!extra && !smoke) { ctx.clearRect(0, 0, innerWidth, innerHeight); return; }
  const n = Math.min(TIER[tier] || 1, 1.5) * k, ps = [];
  const main = effect === "mix" ? ["sparks", "fire", "confetti", "stars"] : [effect];
  if (extra) main.forEach((e) => gen(e, cx, cy, rad, rgb, effect === "mix" ? n * 0.55 : n, ps));
  if (smoke) puff(cx, cy, rad, rgb, ps);
  let last = performance.now();
  (function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of ps) {
      p.t += dt; if (p.t < 0) { alive++; continue; }
      const q = p.t / p.life; if (q >= 1) continue; alive++;
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      if (p.k === "smoke") {
        const d = Math.exp(-2.6 * dt); p.vx *= d; p.vy = p.vy * d - 20 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const s = p.size * (1 + (p.grow - 1) * q), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s), c = p.tint ? rgb : "225,235,255", al = (1 - q) * (1 - q) * 0.5;
        g.addColorStop(0, `rgba(${c},${al})`); g.addColorStop(1, `rgba(${c},0)`);
        ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.fill();
      } else if (p.k === "spark") {
        const d = Math.exp(-1.4 * dt); p.vx *= d; p.vy = p.vy * d + (p.g ?? 520) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const c = p.rgb || rgb; ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = `rgba(${c},${1 - q})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - q * 0.6), 0, TAU); ctx.fill();
      } else if (p.k === "flame") {
        p.x += (p.vx + Math.sin(p.t * 9 + p.y) * 30) * dt; p.y += p.vy * dt; p.vy *= Math.exp(-0.7 * dt);
        const s = p.size * (1 - q * 0.7), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s);
        const core = q < 0.3 ? "255,200,70" : q < 0.65 ? "255,120,25" : "190,45,20";
        g.addColorStop(0, `rgba(${core},${0.5 * (1 - q)})`); g.addColorStop(1, `rgba(${core},0)`);
        ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.fill();
      } else if (p.k === "conf") {
        p.vx *= Math.exp(-0.9 * dt); p.vy = p.vy * Math.exp(-0.9 * dt) + 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = Math.min(1, (1 - q) * 3); ctx.fillStyle = `hsl(${p.hue},95%,60%)`;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.t * 9 + p.hue)); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      } else if (p.k === "pix") {
        p.vx *= Math.exp(-1.2 * dt); p.vy = p.vy * Math.exp(-1.2 * dt) + 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (q > 0.7 && Math.floor(p.t * 24) % 2) continue;                       // 8-bit blink at the end
        ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = `rgb(${p.c})`;
        ctx.fillRect(Math.round(p.x / p.px) * p.px, Math.round(p.y / p.px) * p.px, p.px, p.px);
      } else if (p.k === "star") {
        const d = Math.exp(-1.6 * dt); p.vx *= d; p.vy = p.vy * d + 60 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const s = p.size * (0.6 + 0.4 * Math.sin(p.t * 14)) * (1 - q * 0.5);
        ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = `rgba(${p.c},${1 - q})`;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * TAU + p.t); ctx.beginPath();
        for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.28 : s; const a = (i * TAU) / 8; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); ctx.restore();
      } else if (p.k === "bolt") {
        if (!p.pts || Math.floor(p.t * 30) !== p.f) { p.f = Math.floor(p.t * 30); p.pts = [[p.x, p.y]]; let x = p.x, y = p.y, a = p.a; const seg = 9;
          for (let i = 0; i < seg; i++) { a += R(-0.55, 0.55); x += Math.cos(a) * p.len / seg; y += Math.sin(a) * p.len / seg; p.pts.push([x, y]); } }
        ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = `rgba(${rgb},${1 - q})`; ctx.lineWidth = 3.5 * (1 - q * 0.6);
        ctx.beginPath(); p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${1 - q})`; ctx.lineWidth = 1.4; ctx.stroke();
      } else if (p.k === "ring") {
        const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - q, 3));
        ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = `rgba(${rgb},${(1 - q) * 0.9})`; ctx.lineWidth = p.w * (1 - q);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
      } else if (p.k === "flash") {
        ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - q) * (1 - q)})`; ctx.fillRect(0, 0, innerWidth, innerHeight);
      }
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    if (alive) requestAnimationFrame(tick); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(last);
}
