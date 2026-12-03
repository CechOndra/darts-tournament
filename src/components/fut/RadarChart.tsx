import { formatRaw, radarFraction, STAT_LABEL, statRanges, type FutCard } from '../../engine/stats.ts';
import type { TournamentState } from '../../engine/state.ts';

// Fixed red: contrasts with every theme's gold (some themes' "info" colour looks too close).
const COMPARE_COLOR = '#dc2626';

/** 6-axis radar (raw min-max or classic 55-99 ratings) with an optional comparison overlay. */
export function RadarChart({ state, cards, card, compare, size = 280, label, compareLabel }: { state: TournamentState; cards: FutCard[]; card: FutCard; compare?: FutCard | null; size?: number; label?: string; compareLabel?: string }) {
  const { radarStyle, statsReference } = state.settings.visibility;
  const raw = radarStyle !== 'RATINGS';
  const ranges = statRanges([...cards.map((x) => x.metrics.raw), ...(statsReference?.players ?? [])]);
  const shown = (rt: FutCard['ratings'][number]) => (raw ? formatRaw(rt.code, rt.raw) : rt.value);
  const c = size / 2;
  const r = size / 2 - Math.max(40, size * 0.14);
  const n = card.ratings.length;
  /** Point on axis i at radius fraction k. */
  const pt = (i: number, k: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [c + Math.cos(a) * r * k, c + Math.sin(a) * r * k] as const;
  };
  const poly = (fc: FutCard) =>
    card.ratings
      .map((rt, i) => {
        const own = fc.ratings.find((x) => x.code === rt.code);
        // Classic: 40 at the center so a 55 rating is still visible.
        const k = raw ? radarFraction(own?.raw ?? 0, ranges[rt.code]) : ((own?.value ?? 55) - 40) / 59;
        return pt(i, k).join(',');
      })
      .join(' ');

  return (
    <figure className="flex flex-col items-center gap-2">
      <svg width={size + 80} height={size} viewBox={`-40 0 ${size + 80} ${size}`} className="h-auto max-w-full" role="img" aria-label="Attribute radar chart">
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <polygon
            key={k}
            points={card.ratings.map((_, i) => pt(i, k).join(',')).join(' ')}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={1}
          />
        ))}
        {card.ratings.map((rt, i) => {
          const [x, y] = pt(i, 1);
          const [lx, ly] = pt(i, 1.15);
          // Side labels grow outwards from the axis end, so they never cover the shapes.
          const side = Math.sign(Math.round(x - c));
          return (
            <g key={rt.code}>
              <line x1={c} y1={c} x2={x} y2={y} stroke="var(--border-subtle)" />
              <text x={side ? x + side * 6 : lx} y={ly} textAnchor={side > 0 ? 'start' : side < 0 ? 'end' : 'middle'} dominantBaseline="middle" fill="var(--text-muted)" style={{ font: '600 12px var(--font-display)' }}>
                {STAT_LABEL[rt.code].short}
                {!compare && ` ${shown(rt)}`}
              </text>
            </g>
          );
        })}
        {compare && <polygon points={poly(compare)} fill={COMPARE_COLOR} fillOpacity={0.18} stroke={COMPARE_COLOR} strokeWidth={2} strokeDasharray="6 3" />}
        <polygon points={poly(card)} fill="var(--accent-gold)" fillOpacity={0.25} stroke="var(--accent-gold)" strokeWidth={2.5} />
      </svg>
      {(label || compareLabel) && (
        <figcaption className="flex gap-4 text-xs">
          {label && <span className="text-accent-gold">{label}</span>}
          {compare && compareLabel && <span style={{ color: COMPARE_COLOR }}>vs {compareLabel}</span>}
        </figcaption>
      )}
      {compare && (
        <table className="text-center text-xs tabular-nums">
          <tbody>
            {card.ratings.map((rt) => {
              const other = compare.ratings.find((x) => x.code === rt.code);
              return (
                <tr key={rt.code}>
                  <td className="px-2 font-mono text-accent-gold">{shown(rt)}</td>
                  <th className="px-2 font-normal text-text-muted">{STAT_LABEL[rt.code].name}</th>
                  <td className="px-2 font-mono" style={{ color: COMPARE_COLOR }}>
                    {other && shown(other)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </figure>
  );
}
