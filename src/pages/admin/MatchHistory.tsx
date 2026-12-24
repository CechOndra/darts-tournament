import { useEffect, useState } from 'react';
import { Notice, SegmentedControl, Select } from '../../components/ui.tsx';
import { filterRecords, headToHead, playerTotals, type HistoryFilter, type PlayerTotals } from '../../engine/history.ts';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { describeControlError } from '../../services/control/index.ts';
import { loadMatchHistory } from '../../services/matchHistory.ts';
import type { MatchRecord } from '../../engine/history.ts';
import { ClipsHint, MatchClips, useSavedClips } from './MatchClips.tsx';

const STATS: { label: string; value: (t: PlayerTotals) => string | number }[] = [
  { label: 'Played', value: (t) => t.matches },
  { label: 'Won', value: (t) => t.wins },
  { label: 'Legs', value: (t) => `${t.legsWon}-${t.legsLost}` },
  { label: '3-dart avg', value: (t) => t.average.toFixed(2) },
  { label: 'Best visit', value: (t) => t.highestVisit },
  { label: '180s', value: (t) => t.maximums },
  { label: 'Best checkout', value: (t) => t.highestCheckout || '-' },
  { label: 'Checkout %', value: (t) => (t.checkoutPct === null ? '-' : `${t.checkoutPct}% (${t.checkouts}/${t.doubleDarts})`) },
  { label: 'Best leg (1v1)', value: (t) => (t.bestLeg === null ? '-' : `${t.bestLeg} darts`) },
];

const EXCLUDED_KEY = 'darts.history.excluded';
const readExcluded = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(EXCLUDED_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

const date = (ms: number) => new Date(ms).toLocaleDateString([], { dateStyle: 'medium' });

/** One finished match, a column per player. */
function MatchStats({ record }: { record: MatchRecord }) {
  const totals = playerTotals([record]);
  const players = record.players.map((p) => ({ ...p, total: totals.find((t) => t.id === p.id)! }));
  return (
    <div className="overflow-x-auto border-t border-border-subtle p-3">
      <table className="w-full">
        <thead>
          <tr>
            <th />
            {players.map((p) => <th key={p.id} className="p-1.5 text-center">{p.name}{p.side === record.winner && ' 🏆'}</th>)}
          </tr>
        </thead>
        <tbody>
          {[...STATS.filter((s) => !['Played', 'Won'].includes(s.label)), { label: 'Darts', value: null }, { label: 'Points scored', value: null }].map((s) => (
            <tr key={s.label} className="border-t border-border-subtle">
              <th className="p-1.5 text-left font-normal text-text-muted">{s.label}</th>
              {players.map((p) => <td key={p.id} className="p-1.5 text-center font-mono tabular-nums">{s.value ? s.value(p.total) : s.label === 'Darts' ? p.darts : p.points}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Statistics over finished tournament games and one-off matches that are not in the trash. */
export function MatchHistory() {
  const { api } = useControl();
  const [records, setRecords] = useState<MatchRecord[] | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>(() => ({ days: 0, type: 'RANKED', power: false, source: 'ALL', excluded: readExcluded() }));
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const { error, run } = useAsyncAction();
  const saved = useSavedClips();

  useEffect(() => {
    void run(async () => setRecords(await loadMatchHistory(api)), describeControlError);
  }, [api, run]);

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!records) return <p className="text-sm text-text-muted">Loading matches...</p>;

  const tournaments = [...new Map(records.flatMap((r) => (r.tournament ? [[r.tournament.id, r.tournament.name] as const] : [])))];
  const toggleTournament = (id: string, counted: boolean) => {
    const excluded = (filter.excluded ?? []).filter((x) => x !== id).concat(counted ? [] : [id]);
    localStorage.setItem(EXCLUDED_KEY, JSON.stringify(excluded));
    setFilter({ ...filter, excluded });
  };
  const setCounted = (all: boolean) => {
    const excluded = all ? [] : tournaments.map(([id]) => id);
    localStorage.setItem(EXCLUDED_KEY, JSON.stringify(excluded));
    setFilter({ ...filter, excluded });
  };
  const shown = filterRecords(records, filter, Date.now());
  const totals = playerTotals(shown);
  const known = (id: string) => (totals.some((t) => t.id === id) ? id : '');
  const first = known(pair[0]) || (totals[0]?.id ?? '');
  // Open on someone the first player has really played against.
  const rival = totals.find((t) => t.id !== first && headToHead(shown, first, t.id).matches > 0);
  const picked: [string, string] = [first, known(pair[1]) || (rival?.id ?? totals[1]?.id ?? '')];
  const versus = picked[0] && picked[1] && picked[0] !== picked[1] ? headToHead(shown, ...picked) : null;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-3">
        <SegmentedControl ariaLabel="Period" value={filter.days} options={[{ value: 0, label: 'All time' }, { value: 90, label: '3 months' }, { value: 30, label: '30 days' }]} onChange={(days) => setFilter({ ...filter, days })} />
        <SegmentedControl ariaLabel="Match type" value={filter.type} options={[{ value: 'RANKED', label: 'Ranked' }, { value: 'FUN', label: 'Fun' }, { value: 'ALL', label: 'Both' }]} onChange={(type) => setFilter({ ...filter, type })} />
        <SegmentedControl ariaLabel="Game" value={filter.power ? 'POWER' : 'NORMAL'} options={[{ value: 'NORMAL', label: 'Normal' }, { value: 'POWER', label: 'Power cards' }]} onChange={(v) => setFilter({ ...filter, power: v === 'POWER' })} />
        <SegmentedControl ariaLabel="Start score" value={filter.startingScore ?? 0} options={[{ value: 0, label: 'Any score' }, { value: 301, label: '301' }, { value: 501, label: '501' }]} onChange={(startingScore) => setFilter({ ...filter, startingScore })} />
        <SegmentedControl ariaLabel="Match length" value={filter.legsToWin ?? 0} options={[{ value: 0, label: 'Any length' }, { value: 1, label: 'BO1' }, { value: 2, label: 'BO3' }, { value: 3, label: 'BO5' }, { value: 4, label: 'BO7' }]} onChange={(legsToWin) => setFilter({ ...filter, legsToWin })} />
        <SegmentedControl ariaLabel="Source" value={filter.source ?? 'ALL'} options={[{ value: 'ALL', label: 'Everything' }, { value: 'MATCHES', label: 'Matches' }, { value: 'TOURNAMENTS', label: 'Tournaments' }]} onChange={(source) => setFilter({ ...filter, source })} />
      </div>

      {filter.source !== 'MATCHES' && tournaments.length > 0 && (
        <fieldset className="surface flex flex-wrap gap-x-5 gap-y-2 p-3 text-sm">
          <legend className="sr-only">Tournaments counted</legend>
          <span className="text-text-muted">Tournaments counted:</span>
          <button type="button" className="font-semibold underline" onClick={() => setCounted(true)}>All</button>
          <button type="button" className="font-semibold underline" onClick={() => setCounted(false)}>None</button>
          {tournaments.map(([id, name]) => (
            <label key={id} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={!filter.excluded?.includes(id)} onChange={(e) => toggleTournament(id, e.target.checked)} />
              {name}
            </label>
          ))}
        </fieldset>
      )}

      {!shown.length ? (
        <Notice tone="info">No finished matches for this choice yet.</Notice>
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
            <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Head to head</h3>
            <div className="grid grid-cols-2 gap-2">
              {picked.map((id, i) => (
                <Select key={i} aria-label={`Head to head player ${i + 1}`} value={id} onChange={(e) => setPair(i === 0 ? [e.target.value, picked[1]] : [picked[0], e.target.value])}>
                  {totals.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              ))}
            </div>
            {versus?.a && versus.b ? (
              <table className="surface w-full table-fixed text-sm">
                <tbody>
                  {STATS.filter((s) => s.label !== 'Played').map((s) => (
                    <tr key={s.label} className="border-t border-border-subtle">
                      <td className="p-2 text-center font-mono tabular-nums">{s.value(versus.a!)}</td>
                      <td className="p-2 text-center text-text-muted">{s.label}</td>
                      <td className="p-2 text-center font-mono tabular-nums">{s.value(versus.b!)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-text-muted">These two have not played against each other in this selection.</p>
            )}
            {versus?.a && <p className="text-center text-xs text-text-muted">{versus.matches} match{versus.matches === 1 ? '' : 'es'} against each other</p>}
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Matches ({shown.length})</h3>
            <ClipsHint saved={saved} />
            <ul className="space-y-2">
              {shown.map((r) => (
                <li key={r.id} className="surface text-sm">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 p-3">
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                      <span className="font-mono font-bold">{r.legs[0]} - {r.legs[1]}</span>
                      <span className="text-xs text-text-muted">{r.tournament ? `${r.tournament.name} · ` : ''}{date(r.at)} · {r.startingScore} · {r.ranked ? 'Ranked' : 'Fun'}</span>
                      <span className="text-xs font-semibold underline">Stats</span>
                    </summary>
                    <MatchStats record={r} />
                  </details>
                  {/* A tournament game's id is "tournament:match". */}
                  <MatchClips saved={saved} event={r.tournament?.id ?? r.id} match={r.tournament && r.id.slice(r.tournament.id.length + 1)} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
