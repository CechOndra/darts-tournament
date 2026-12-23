import { Check, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { BullBoard } from '../../components/match/BullBoard.tsx';
import { Button } from '../../components/ui.tsx';
import { bullDartsNeeded, type BullDart } from '../../engine/bullOff.ts';
import type { MatchView } from '../../engine/match.ts';
import { isRemote } from '../../engine/oneOff.ts';
import { teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { Side } from '../../engine/types.ts';
import { useDispatch } from '../../hooks/TransportProvider.tsx';
import { useMayScore } from './RemoteSeat.tsx';

const SIDE_COLOR: Record<Side, string> = { home: '#2563eb', away: '#f97316' };

/**
 * Bull-off: each side taps where its dart landed (on one tablet in turn; remote, each phone its own side).
 * Once every dart is in, the closest decides who throws first.
 */
export function BullOffPanel({ state, view, onManual }: { state: TournamentState; view: MatchView; onManual: (s: Side) => void }) {
  const dispatch = useDispatch();
  const mayScore = useMayScore();
  const [pending, setPending] = useState<BullDart | null>(null);
  const [manual, setManual] = useState(false);
  const setup = view.setup!;
  const legIndex = view.currentLegIndex;
  const sides: Side[] = ['home', 'away'];
  const name = (s: Side) => teamName(state, view.teamIds[s]);
  const players = (s: Side) => state.teams.find((t) => t.id === view.teamIds[s])?.playerIds.length ?? 1;
  const need = (s: Side) => bullDartsNeeded(setup.decision, players(s));
  const darts = (s: Side) => setup.bullOff?.[s] ?? [];
  const open = sides.filter((s) => darts(s).length < need(s));
  const inputSide = open.find((s) => mayScore(view.teamIds[s]));
  const marks = sides.flatMap((s) => darts(s).map((dart) => ({ color: SIDE_COLOR[s], dart })));
  const confirm = () => {
    if (!pending || !inputSide) return;
    void dispatch({ type: 'BULL_OFF_DART', legIndex, side: inputSide, x: pending.x, y: pending.y }, { persist: 'immediate' });
    setPending(null);
  };
  return (
    <div className="space-y-2">
      <ul className="grid grid-cols-2 gap-2 text-sm">
        {sides.map((s) => (
          <li key={s} className="flex items-center justify-between gap-2 rounded-md border border-border-subtle px-2 py-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: SIDE_COLOR[s] }} />
              <span className="truncate font-semibold">{name(s)}</span>
            </span>
            <span className="shrink-0 text-text-muted">
              {darts(s).length}/{need(s)}
            </span>
          </li>
        ))}
      </ul>
      {(setup.bullOffTies ?? 0) > 0 && marks.length === 0 && <p className="rounded-md bg-accent-warning/15 px-3 py-1 text-center text-sm font-semibold">Level! Throw the bull again.</p>}
      <p className="text-center font-semibold">
        {inputSide
          ? `${name(inputSide)}${need(inputSide) > 1 ? ` (dart ${darts(inputSide).length + 1} of ${need(inputSide)})` : ''}: tap where the dart landed`
          : `Waiting for ${open.map(name).join(' and ')}`}
      </p>
      {!isRemote(state) && (
        <p className="text-center text-xs text-text-muted">
          With AutoDarts on Auto the dart appears by itself: do not tap.{need('home') + need('away') > 3 && ' After three darts take them out, then throw the rest.'}
        </p>
      )}
      <BullBoard marks={marks} pending={pending} onTap={inputSide ? setPending : undefined} />
      <div className="grid grid-cols-2 gap-2">
        <Button
          icon={RotateCcw}
          disabled={!sides.some((s) => darts(s).length && mayScore(view.teamIds[s]))}
          onClick={() => {
            const s = [...sides].reverse().find((x) => darts(x).length && mayScore(view.teamIds[x]));
            if (s) void dispatch({ type: 'BULL_OFF_UNDO', legIndex, side: s }, { persist: 'immediate' });
          }}
        >
          Undo
        </Button>
        <Button variant="primary" icon={Check} disabled={!pending} onClick={confirm}>
          Confirm
        </Button>
      </div>
      <button type="button" className="mx-auto block text-xs text-text-muted underline" onClick={() => setManual(!manual)}>
        {manual ? 'Hide' : 'Or just pick the winner'}
      </button>
      {manual && (
        <div className="grid grid-cols-2 gap-2">
          {sides.map((s) => (
            <Button key={s} size="sm" onClick={() => onManual(s)}>
              <span className="truncate">{name(s)} won</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** After the bull-off: who won, with both darts on the board (shown until the game starts). */
export function BullOffResult({ state, view }: { state: TournamentState; view: MatchView }) {
  const setup = view.setup;
  if (!setup?.firstTeam || !setup.bullOff || setup.resolvedBy !== 'BULL_UP') return null;
  const marks = (['home', 'away'] as Side[]).flatMap((s) => (setup.bullOff?.[s] ?? []).map((dart) => ({ color: SIDE_COLOR[s], dart })));
  if (!marks.length) return null;
  return (
    <div className="space-y-2 text-center">
      <p className="font-display text-xl font-bold uppercase">
        <span style={{ color: SIDE_COLOR[setup.firstTeam] }}>{teamName(state, view.teamIds[setup.firstTeam])}</span> wins the bull-off
      </p>
      <BullBoard marks={marks} pending={null} size="min(100%, 28vh)" />
    </div>
  );
}
