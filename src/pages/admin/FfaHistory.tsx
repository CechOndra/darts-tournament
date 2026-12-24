import { useEffect, useState } from 'react';
import { Notice, SegmentedControl, Select } from '../../components/ui.tsx';
import { ffaTotals, filterFfa, type FfaFilter, type FfaRecord, type FfaTotals } from '../../engine/ffaHistory.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { loadFfaHistory } from '../../services/ffaHistory.ts';
import { ClipsBar, MatchClips, useSavedClips } from './MatchClips.tsx';
import { MatchHistory } from './MatchHistory.tsx';

const STATS: { label: string; value: (t: FfaTotals) => string | number }[] = [
  { label: 'Games', value: (t) => t.games },
  { label: 'Won', value: (t) => t.wins },
  { label: 'Win %', value: (t) => `${Math.round((100 * t.wins) / t.games)}%` },
  { label: 'Avg place', value: (t) => t.averagePlace.toFixed(2) },
  { label: 'Legs', value: (t) => t.legs },
  { label: '3-dart avg', value: (t) => t.average.toFixed(2) },
  { label: 'Best visit', value: (t) => t.highestVisit },
  { label: '100+', value: (t) => t.tons },
  { label: '180s', value: (t) => t.maximums },
  { label: 'Best checkout', value: (t) => t.highestCheckout || '-' },
  { label: 'Checkout %', value: (t) => (t.checkoutPct === null ? '-' : `${t.checkoutPct}% (${t.checkouts}/${t.doubleDarts})`) },
  { label: 'Best leg', value: (t) => (t.bestLeg === null ? '-' : `${t.bestLeg} darts`) },
];
const OUT_LABEL = { DOUBLE_OUT: 'double out', SINGLE_DOUBLE_OUT: 'single or double out', STRAIGHT_OUT: 'single out' } as const;
const date = (ms: number) => new Date(ms).toLocaleDateString([], { dateStyle: 'medium' });

/** History page: matches and tournaments as before, or the free-for-all statistics. */
export function HistoryView() {
  const [view, setView] = useState<'MATCHES' | 'FFA'>('MATCHES');
  return (
    <div className="space-y-4">
      <SegmentedControl ariaLabel="History of" value={view} options={[{ value: 'MATCHES', label: 'Matches & tournaments' }, { value: 'FFA', label: 'Free-for-all' }]} onChange={setView} />
      {view === 'FFA' ? <FfaHistory /> : <MatchHistory />}
    </div>
  );
}

/** One finished game, a column per player in finishing order. */
function GameStats({ record }: { record: FfaRecord }) {
  // Totals leave guests out; one game shows everybody.
  const totals = ffaTotals([{ ...record, players: record.players.map((p) => ({ ...p, guest: false })) }]);
  const players = [...record.players].sort((a, b) => a.place - b.place).map((p) => totals.find((t) => t.id === p.id)!);
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead><tr><th />{players.map((p) => <th key={p.id} className="p-1.5 text-center">{p.name}</th>)}</tr></thead>
        <tbody>
          {STATS.filter((s) => !['Games', 'Won', 'Win %', 'Avg place'].includes(s.label)).map((s) => (
            <tr key={s.label} className="border-t border-border-subtle">
              <th className="p-1.5 text-left font-normal text-text-muted">{s.label}</th>
              {players.map((p) => <td key={p.id} className="p-1.5 text-center font-mono tabular-nums">{s.value(p)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Statistics per player over finished free-for-all games (not in the trash), with filters. */
function FfaHistory() {
  const { api } = useControl();
  const [records, setRecords] = useState<FfaRecord[] | null>(null);
  const [filter, setFilter] = useState<FfaFilter>({ days: 0, type: 'RANKED', size: 0, startingScore: 0, mode: 'ANY', playerId: '' });
  const { error, run } = useAsyncAction();
  const saved = useSavedClips();

  useEffect(() => {
    void run(async () => setRecords(await loadFfaHistory(api)), describeControlError);
  }, [api, run]);

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!records) return <p className="text-sm text-text-muted">Loading games...</p>;

  const shown = filterFfa(records, filter, Date.now());
  const totals = ffaTotals(shown);
  const everyone = ffaTotals(records);
  const set = <K extends keyof FfaFilter>(k: K, v: FfaFilter[K]) => setFilter({ ...filter, [k]: v });
  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-2">
        <SegmentedControl ariaLabel="Period" value={filter.days} options={[{ value: 0, label: 'All time' }, { value: 90, label: '3 months' }, { value: 30, label: '30 days' }]} onChange={(v) => set('days', v)} />
        <SegmentedControl ariaLabel="Game type" value={filter.type} options={[{ value: 'RANKED', label: 'Counted' }, { value: 'FUN', label: 'Fun' }, { value: 'ALL', label: 'Both' }]} onChange={(v) => set('type', v)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select aria-label="Player" value={filter.playerId} onChange={(e) => set('playerId', e.target.value)}>
          <option value="">Any player</option>
          {everyone.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select aria-label="Number of players" value={filter.size} onChange={(e) => set('size', Number(e.target.value))}>
          <option value={0}>Any number of players</option>
          {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} players</option>)}
        </Select>
        <Select aria-label="Starting score" value={filter.startingScore} onChange={(e) => set('startingScore', Number(e.target.value))}>
          <option value={0}>Any starting score</option>
          {[301, 501, 701].map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
        <Select aria-label="Legs to win" value={filter.legsToWin ?? 0} onChange={(e) => set('legsToWin', Number(e.target.value))}>
          <option value={0}>Any number of legs</option>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>First to {n}</option>)}
        </Select>
        <Select aria-label="Finish" value={filter.mode} onChange={(e) => set('mode', e.target.value as FfaFilter['mode'])}>
          <option value="ANY">Any finish</option>
          {Object.entries(OUT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>

      {!shown.length ? (
        <Notice tone="info">No finished free-for-all games for this choice yet. Guests are not tracked, only library players.</Notice>
      ) : (
        <>
          <section className="space-y-2">
            <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Players</h3>
            <div className="surface overflow-x-auto">
              <table className="w-full text-sm whitespace-nowrap">
                <thead>
                  <tr className="text-left text-xs text-text-muted">
                    <th className="p-2">Player</th>
                    {STATS.map((s) => <th key={s.label} className="p-2 text-right">{s.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {totals.map((t) => (
                    <tr key={t.id} className="border-t border-border-subtle">
                      <td className="p-2 font-semibold">{t.name}</td>
                      {STATS.map((s) => <td key={s.label} className="p-2 text-right font-mono tabular-nums">{s.value(t)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="space-y-2">
            <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Games ({shown.length})</h3>
            <ClipsBar saved={saved} />
            <ul className="space-y-2">
              {shown.map((r) => (
                <li key={r.id} className="surface space-y-1 p-3 text-sm">
                  <p className="text-xs text-text-muted">{date(r.at)} · {r.startingScore} · {OUT_LABEL[r.mode as keyof typeof OUT_LABEL] ?? r.mode} · first to {r.legsToWin}{r.handicaps && ` · ${r.handicaps}`} · {r.ranked ? 'Counted' : 'Fun'}</p>
                  <p>
                    {[...r.players].sort((a, b) => a.place - b.place).map((p, i) => (
                      <span key={p.id}>{i > 0 && ' · '}<strong className={p.place === 1 ? 'text-accent-gold' : ''}>{p.place}. {p.name}</strong> <span className="text-text-muted">({p.legs})</span></span>
                    ))}
                  </p>
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold underline">Stats</summary>
                    <GameStats record={r} />
                  </details>
                  <MatchClips saved={saved} event={r.id} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
