import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveTournamentId } from '../hooks/ControlProvider.tsx';
import { TournamentScope, useTournamentState } from '../hooks/TransportProvider.tsx';
import { useMatchView } from '../hooks/useMatch.ts';
import { PRACTICE_EVENT, type PracticeEvent } from '../services/boardMapEvents.ts';
import { useTransportContext } from '../hooks/TransportProvider.tsx';

/** Projection-mapping canvas: pure black, a second projector aimed at the real dartboard (Milestone 6). */

type Pt = [number, number];
const STORE = 'board-map-v1';
const R = 170; // double-ring outer radius, board units
const C = 200; // board centre in the 400x400 board space
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
// Ring edges (inner, outer) in the same units as R: bull, outer bull, inner single, triple, outer single, double.
const RINGS = { bull: [0, 6.35], outerBull: [6.35, 15.9], inner: [15.9, 99], triple: [99, 107], outer: [107, 162], double: [162, 170] } as const;
// Singles on these wedges are black on a real board: a projector can barely light them, so they get a brighter fill + outline.
const BLACK = new Set([20, 18, 13, 10, 2, 3, 7, 8, 14, 12]);
const SRC: Pt[] = [[C, C - R], [C + R, C], [C, C + R], [C - R, C]]; // Top, Right, Bottom, Left

const polar = (r: number, deg: number): Pt => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)];
function sector(r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = polar(r1, a0), [x1, y1] = polar(r1, a1), [x2, y2] = polar(r0, a1), [x3, y3] = polar(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
}

/** Solve the 3x3 homography taking the 4 src points to the 4 dst points, as a CSS matrix3d. */
function matrix3d(dst: Pt[]): string {
  const m: number[][] = [];
  SRC.forEach(([x, y], i) => {
    const [u, v] = dst[i] ?? [0, 0];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  const at = (r: number) => m[r] as number[];
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(at(r)[c]!) > Math.abs(at(p)[c]!)) p = r;
    [m[c], m[p]] = [at(p), at(c)];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = at(r)[c]! / at(c)[c]!;
      for (let k = c; k < 9; k++) at(r)[k]! -= f * at(c)[k]!;
    }
  }
  const [a, b, c, d, e, f, g, h] = m.map((row, i) => row[8]! / row[i]!);
  return `matrix3d(${a},${d},0,${g},${b},${e},0,${h},0,0,1,0,${c},${f},0,1)`;
}

function defaultPts(): Pt[] {
  const cx = innerWidth / 2, cy = innerHeight / 2, r = Math.min(innerWidth, innerHeight) * 0.42;
  return [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
}

const COLORS = { glow: '#ffffff', mask: '#00e5ff', hit: '#0044ff', ring: '#ff00d4', clock: '#ffe600', surround: '#ffffff' };
type Colors = typeof COLORS;
// Board units (double ring outer = 170). num* = band of per-segment lights over the printed numbers; sur* = full ring over the surround.
const SIZES = { numIn: 182, numOut: 218, surIn: 225, surOut: 290, surGlow: 0 };
type Sizes = typeof SIZES;
interface Saved { pts: Pt[]; glow: number; colors: Colors; sizes: Sizes }
const annulus = (r0: number, r1: number) => `M${C - r1} ${C}a${r1} ${r1} 0 1 0 ${2 * r1} 0a${r1} ${r1} 0 1 0 ${-2 * r1} 0ZM${C - r0} ${C}a${r0} ${r0} 0 1 1 ${2 * r0} 0a${r0} ${r0} 0 1 1 ${-2 * r0} 0Z`;
function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Saved> | null;
    if (s?.pts?.length === 4) return { pts: s.pts, glow: s.glow ?? 0, colors: { ...COLORS, ...s.colors }, sizes: { ...SIZES, ...s.sizes } };
  } catch { /* fall through to defaults */ }
  return { pts: defaultPts(), glow: 0, colors: COLORS, sizes: SIZES };
}

interface Hit { segment: number; multiplier: number; n: number }

export function BoardMapPage() {
  const id = useLiveTournamentId();
  return <div className="h-dvh overflow-hidden bg-black">{id ? <TournamentScope tournamentId={id}><Board scoped /></TournamentScope> : <Board />}</div>;
}

/** Practice drills arrive as live events (they are not tournament state). Must sit inside a TournamentScope. */
function PracticeFeed({ onEvent }: { onEvent: (e: PracticeEvent) => void }) {
  const { transport } = useTransportContext();
  useEffect(() => transport?.onLiveEvent((e) => e.type === PRACTICE_EVENT && onEvent(e.payload as PracticeEvent)), [transport, onEvent]);
  return null;
}

function Board({ scoped = false }: { scoped?: boolean }) {
  const state = useTournamentState();
  const view = useMatchView(state);
  const [saved, setSaved] = useState(load);
  const [calibrating, setCalibrating] = useState(false);
  const [hit, setHit] = useState<Hit | null>(null);
  // Demo panel (D key): fakes hits and card effects so the projection can be tried without a match.
  const [demo, setDemo] = useState<{ open: boolean; parity: 'EVEN' | 'ODD' | null; bottom: boolean; clock: number; n: number }>({ open: false, parity: null, bottom: false, clock: 0, n: 0 });
  const fire = (segment: number, multiplier: number) => {
    setHit({ segment, multiplier, n: ++n.current });
    setTimeout(() => setHit((h) => (h && h.n === n.current ? null : h)), 1200);
  };
  const [practice, setPractice] = useState<PracticeEvent | null>(null);
  const lastPractice = useRef(0);
  const onPractice = useCallback((e: PracticeEvent) => {
    setPractice(e.active ? e : null);
    if (e.active && e.dart && e.n > lastPractice.current) fire(e.dart.segment, e.dart.multiplier);
    lastPractice.current = e.active ? e.n : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const drag = useRef<number | null>(null);
  const { pts, glow, colors, sizes } = saved;

  useEffect(() => localStorage.setItem(STORE, JSON.stringify(saved)), [saved]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'c') setCalibrating((v) => !v);
      if (e.key.toLowerCase() === 'd') setDemo((d) => ({ ...d, open: !d.open }));
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);

  // A new dart: the last dart of the current visit, or the first dart of a later one. Not on first load.
  // Free-for-all keeps its darts in one list (the checkout dart opens a fresh leg), so count darts overall there.
  const ffaDarts = state?.ffa?.darts;
  const leg = view?.currentLeg;
  const visit = leg?.visits[leg.visits.length - 1];
  const dart = ffaDarts ? ffaDarts[ffaDarts.length - 1] : visit?.darts[visit.darts.length - 1];
  const key = ffaDarts ? 'ffa' : view && visit ? `${view.match.id}-${view.currentLegIndex}-${visit.visitIndex}` : '';
  const count = ffaDarts ? ffaDarts.length : (visit?.darts.length ?? 0);
  const prev = useRef<{ key: string; count: number } | null>(null);
  const n = useRef(0);
  useEffect(() => {
    const before = prev.current;
    prev.current = { key, count };
    if (!before || !dart) return;
    const added = ffaDarts ? key === before.key && count === before.count + 1 : before.key === key ? count > before.count : count === 1 && key !== before.key;
    if (!added) return;
    setHit({ segment: dart.segment, multiplier: dart.multiplier, n: ++n.current });
    const t = setTimeout(() => setHit(null), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, count]);

  const turn = view?.turn;
  const dartNo = turn?.darts.length ?? 0;
  const mods = turn?.mods;
  const parity = demo.parity ?? (mods?.parity && (!mods.parityDart1Only || dartNo === 0) ? mods.parity : null);
  const bottom = demo.bottom || (!!mods?.bottomHalf && (!mods.bottomHalfDart1Only || dartNo === 0));
  const clock = demo.clock || (mods?.shotClockSeconds && turn && dartNo < turn.maxDarts ? mods.shotClockSeconds : 0);
  // A practice drill's current target (e.g. around the clock) lights like a mask: only that segment, bulls for 25.
  const target = practice?.target ?? null;
  const allowed = (seg: number) => (!parity || (seg % 2 === 0) === (parity === 'EVEN')) && (!bottom || (seg >= 1 && seg <= 10)) && (target === null || seg === target);
  const masked = !!parity || bottom || target !== null;
  const bullOk = target === null || target === 25;

  const transform = useMemo(() => matrix3d(pts), [pts]);
  // The ambient light (board glow + surround) is a throwing aid: it switches off while any effect shows, for contrast.
  const effect = !!hit || masked || clock > 0;
  const ambient = effect ? 0 : 1;
  // Hit beats allowed-mask beats ambient glow; each has its own colour.
  const fill = (lit: boolean, hot: boolean) =>
    hot ? { fill: colors.hit, fillOpacity: 1 } : lit ? { fill: colors.mask, fillOpacity: 0.8 } : { fill: colors.glow, fillOpacity: glow * ambient };
  const stroke = calibrating ? '#fff' : 'none';
  const isHit = (seg: number, mult: number) => hit && hit.segment === seg && hit.multiplier === mult;
  const bed = (seg: number, mult: number, d: string, k: string, dark = false) => {
    const hot = !!isHit(seg, mult);
    const lit = hot || (masked && allowed(seg));
    const f = fill(masked && allowed(seg), hot);
    const boost = dark && lit;
    return (
      <path
        key={k}
        d={d}
        {...f}
        style={boost ? { fill: `color-mix(in srgb, ${f.fill} 45%, white)` } : undefined}
        stroke={boost ? f.fill : stroke}
        strokeWidth={boost ? 2.4 : 0.6}
        className={hot ? 'bm-hit' : undefined}
      />
    );
  };
  const beds = ORDER.flatMap((seg, i) => {
    const a0 = i * 18 - 9, a1 = i * 18 + 9;
    return [
      bed(seg, 1, sector(...RINGS.inner, a0, a1), `i${seg}`, BLACK.has(seg)),
      bed(seg, 3, sector(...RINGS.triple, a0, a1), `t${seg}`),
      bed(seg, 1, sector(...RINGS.outer, a0, a1), `o${seg}`, BLACK.has(seg)),
      bed(seg, 2, sector(...RINGS.double, a0, a1), `d${seg}`),
    ];
  });
  // Number ring: a band per segment over the printed numbers, lit by a hit (bulls light them all) or by the allowed-mask.
  const numbers = ORDER.map((seg, i) => {
    const hot = !!hit && (hit.segment === seg || hit.segment === 25 || hit.segment === 50);
    const lit = hot || (masked && allowed(seg));
    return <path key={`n${seg}`} d={sector(sizes.numIn, sizes.numOut, i * 18 - 9, i * 18 + 9)} fill={colors.ring} fillOpacity={lit ? 1 : 0} className={hot ? 'bm-hit' : undefined} />;
  });
  const big = hit && ((hit.segment === 20 && hit.multiplier === 3) || hit.segment === 50);

  const move = (e: React.PointerEvent) => {
    const i = drag.current;
    if (i === null) return;
    setSaved((s) => ({ ...s, pts: s.pts.map((p, j) => (j === i ? [e.clientX, e.clientY] : p)) as Pt[] }));
  };

  return (
    <div className="relative h-full w-full select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)}>
      {scoped && <PracticeFeed onEvent={onPractice} />}
      <style>{`
        @keyframes bm-hit{0%{opacity:1}100%{opacity:0}}
        svg.bm path,svg.bm circle{transition:fill-opacity .25s}
        .bm-hit{animation:bm-hit 1.2s ease-out forwards}
        @keyframes bm-shock{0%{r:10;opacity:1}100%{r:230;opacity:0}}
        @keyframes bm-clock{from{stroke-dashoffset:0}to{stroke-dashoffset:100}}
      `}</style>
      <svg className="bm" width={400} height={400} viewBox="0 0 400 400" overflow="visible" style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform }}>
        {calibrating && ORDER.map((seg, i) => <path key={`g${seg}`} d={sector(sizes.numIn, sizes.numOut, i * 18 - 9, i * 18 + 9)} fill="none" stroke="#888" strokeWidth={0.6} />)}
        <path d={annulus(sizes.surIn, sizes.surOut)} fillRule="evenodd" fill={colors.surround} fillOpacity={sizes.surGlow * ambient} stroke={calibrating ? '#888' : 'none'} strokeWidth={0.6} />
        {big && <path key={`s${hit.n}`} d={annulus(sizes.surIn, sizes.surOut)} fillRule="evenodd" fill={colors.hit} className="bm-hit" />}
        {numbers}
        {beds}
        <circle cx={C} cy={C} r={RINGS.outerBull[1]} {...fill(masked && bullOk && !bottom && parity !== "EVEN", hit?.segment === 25)} stroke={stroke} strokeWidth={0.6} />
        <circle cx={C} cy={C} r={RINGS.bull[1]} {...fill(masked && bullOk && !bottom && parity !== 'ODD', hit?.segment === 50)} stroke={stroke} strokeWidth={0.6} />
        {calibrating && <circle cx={C} cy={C} r={R} fill="none" stroke="#0f0" strokeWidth={1.5} />}
        {clock > 0 && <circle key={`${key}-${demo.n}`} cx={C} cy={C} r={sizes.numOut + 8} pathLength={100} fill="none" stroke={colors.clock} strokeWidth={7} strokeDasharray="100" style={{ animation: `bm-clock ${clock}s linear forwards`, transform: 'rotate(-90deg)', transformOrigin: `${C}px ${C}px` }} />}
        {big && <circle key={hit.n} cx={C} cy={C} r={10} fill="none" stroke={colors.hit} strokeWidth={5} style={{ animation: 'bm-shock 1.2s ease-out forwards' }} />}
      </svg>
      {demo.open && (
        <div className="absolute top-4 left-4 flex max-w-sm flex-wrap gap-2 rounded bg-neutral-900 p-3 text-sm text-white">
          {([['T20', 20, 3], ['D16', 16, 2], ['S5', 5, 1], ['25', 25, 1], ['Bull', 50, 1]] as const).map(([l, sg, m]) => (
            <button key={l} type="button" className="rounded border px-2 py-1" onClick={() => fire(sg, m)}>{l}</button>
          ))}
          <span className="w-full" />
          <button type="button" className="rounded border px-2 py-1" onClick={() => setDemo((d) => ({ ...d, parity: 'EVEN' }))}>Even only</button>
          <button type="button" className="rounded border px-2 py-1" onClick={() => setDemo((d) => ({ ...d, parity: 'ODD' }))}>Odd only</button>
          <button type="button" className="rounded border px-2 py-1" onClick={() => setDemo((d) => ({ ...d, bottom: !d.bottom }))}>1-10 only</button>
          <button type="button" className="rounded border px-2 py-1" onClick={() => setDemo((d) => ({ ...d, clock: 10, n: d.n + 1 }))}>Shot clock 10s</button>
          <button type="button" className="rounded border px-2 py-1" onClick={() => setDemo((d) => ({ ...d, parity: null, bottom: false, clock: 0 }))}>Clear</button>
          <span className="w-full" />
          {(['hit', 'mask', 'ring', 'clock', 'surround', 'glow'] as const).map((k) => (
            <label key={k} className="flex items-center gap-1 capitalize">
              <input type="color" value={colors[k]} onChange={(e) => setSaved((sv) => ({ ...sv, colors: { ...sv.colors, [k]: e.target.value } }))} />
              {k}
            </label>
          ))}
          <label className="flex w-full items-center gap-2">
            Ambient glow {Math.round(glow * 100)}%
            <input type="range" min={0} max={0.5} step={0.01} value={glow} onChange={(e) => setSaved((sv) => ({ ...sv, glow: +e.target.value }))} />
          </label>
          <span className="w-full text-xs text-neutral-400">D = hide this panel, C = calibrate</span>
        </div>
      )}
      {calibrating && (
        <>
          {pts.map(([x, y], i) => (
            <div key={i} onPointerDown={(e) => { drag.current = i; e.currentTarget.setPointerCapture(e.pointerId); }} title={['Top', 'Right', 'Bottom', 'Left'][i]} className="absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-2 border-red-500 bg-red-500/40" style={{ left: x, top: y }} />
          ))}
          <div className="absolute bottom-4 left-4 flex max-w-3xl flex-wrap items-center gap-4 rounded bg-neutral-900 p-3 text-sm text-white">
            <span>Drag the 4 handles onto the outer edge of the double ring (top, right, bottom, left). C = done.</span>
            <label className="flex items-center gap-2">
              Glow {Math.round(glow * 100)}%
              <input type="range" min={0} max={0.5} step={0.01} value={glow} onChange={(e) => setSaved((s) => ({ ...s, glow: +e.target.value }))} />
            </label>
            {([['numIn', 'Number ring from', 165, 300], ['numOut', 'Number ring to', 165, 300], ['surIn', 'Surround from', 165, 400], ['surOut', 'Surround to', 165, 400]] as const).map(([k, l, min, max]) => (
              <label key={k} className="flex items-center gap-2">
                {l} {sizes[k]}
                <input type="range" min={min} max={max} value={sizes[k]} onChange={(e) => setSaved((s) => ({ ...s, sizes: { ...s.sizes, [k]: +e.target.value } }))} />
              </label>
            ))}
            <label className="flex items-center gap-2">
              Surround light {Math.round(sizes.surGlow * 100)}%
              <input type="range" min={0} max={1} step={0.02} value={sizes.surGlow} onChange={(e) => setSaved((s) => ({ ...s, sizes: { ...s.sizes, surGlow: +e.target.value } }))} />
            </label>
            <button type="button" className="rounded border px-2 py-1" onClick={() => setSaved((s) => ({ ...s, pts: defaultPts(), sizes: SIZES }))}>Reset</button>
          </div>
        </>
      )}
    </div>
  );
}
