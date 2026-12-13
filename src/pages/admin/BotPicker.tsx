import { Info, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { BOT_LEVELS, type BotRecord } from '../../engine/bot.ts';

const TAGLINE = ['Just picked up the darts', 'Weekend pub thrower', 'Solid league regular', 'Steady club player', 'Hits tons for fun', 'Heavy scorer, rarely misses a chance', 'Tour standard'];
// Strength bars go from green (easy) to red (hard).
const BAR = ['bg-emerald-400', 'bg-lime-400', 'bg-yellow-400', 'bg-amber-400', 'bg-orange-500', 'bg-red-500', 'bg-rose-600'];

const spread = (sd: number) => (sd < 22 ? 'very steady' : sd < 28 ? 'fairly steady' : sd < 34 ? 'up and down' : 'streaky, big highs and lows');

/** Bot level cards: name, strength and your record against it; the numbers only on request. */
export function BotPicker({ value, onChange, records }: { value: string; onChange: (v: string) => void; records: BotRecord[] }) {
  const [info, setInfo] = useState<number | null>(null);
  const shown = info === null ? null : BOT_LEVELS[info]!;
  const card = 'relative flex flex-col gap-2 rounded-lg border p-3 text-left transition';
  const on = 'border-accent-gold bg-accent-gold/10 ring-2 ring-accent-gold/50';
  const off = 'border-border-subtle bg-bg-elevated/60 hover:border-border-strong hover:-translate-y-0.5';

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Bot level" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {BOT_LEVELS.map((l, i) => {
          const mine = records.filter((r) => r.level === i);
          const wins = mine.filter((r) => r.won).length;
          return (
            <div key={l.name} className={`${card} ${value === String(i) ? on : off}`}>
              <button type="button" role="radio" aria-checked={value === String(i)} onClick={() => onChange(String(i))} className="absolute inset-0 rounded-lg" aria-label={`${l.name} bot`} />
              <div className="pointer-events-none flex items-start justify-between gap-1">
                <span className="font-display text-lg leading-tight tracking-wide uppercase">{l.name}</span>
              </div>
              <div className="pointer-events-none flex gap-0.5" aria-hidden>
                {BOT_LEVELS.map((_, k) => <span key={k} className={`h-1.5 flex-1 rounded-full ${k <= i ? BAR[i] : 'bg-border-subtle'}`} />)}
              </div>
              <span className="pointer-events-none text-xs text-text-muted">{TAGLINE[i]}</span>
              {mine.length > 0 && <span className="pointer-events-none text-xs font-semibold tabular-nums">You: {wins}-{mine.length - wins}</span>}
              <button
                type="button"
                aria-label={`About the ${l.name} bot`}
                aria-expanded={info === i}
                onClick={() => setInfo(info === i ? null : i)}
                className={`absolute top-2 right-2 rounded-full p-1 ${info === i ? 'text-accent-gold' : 'text-text-muted hover:text-text-primary'}`}
              >
                <Info size={16} />
              </button>
            </div>
          );
        })}
        <button type="button" role="radio" aria-checked={value === 'custom'} onClick={() => onChange('custom')} className={`${card} ${value === 'custom' ? on : off}`}>
          <span className="flex items-center gap-2 font-display text-lg leading-tight tracking-wide uppercase">
            <SlidersHorizontal size={16} aria-hidden /> Custom
          </span>
          <span className="text-xs text-text-muted">Set the bot up yourself</span>
        </button>
      </div>
      {shown && (
        <div className="rounded-lg border border-border-subtle bg-bg-elevated/60 p-3 text-sm">
          <p className="font-semibold">{shown.name} bot</p>
          <p className="text-text-muted">
            Averages about <strong className="text-text-primary">{shown.skill.average}</strong> per 3 darts, hits <strong className="text-text-primary">{shown.skill.doublePct}%</strong> of darts at a double, and its visits are {spread(shown.skill.sd)} (±{shown.skill.sd}).
          </p>
        </div>
      )}
    </div>
  );
}
