import { Smartphone, Users } from 'lucide-react';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { AdminPinGate } from '../../components/AdminPinGate.tsx';
import { Button } from '../../components/ui.tsx';
import { ffaLabels } from '../../engine/ffa.ts';
import { isRemote } from '../../engine/oneOff.ts';
import { useTournamentState } from '../../hooks/TransportProvider.tsx';
import type { TournamentState } from '../../engine/state.ts';

/** Who this phone scores for: a team id (one-off), a player name (free-for-all) or ALL. */
export const ALL = '*';
interface Side {
  key: string;
  label: string;
}

/** One-off: the teams. Free-for-all: the players, keyed by name (indexes change when the order is shuffled). */
export function remoteSides(state: TournamentState): Side[] {
  if (state.ffa) {
    const labels = ffaLabels(state.ffa.config);
    return state.ffa.config.names.map((key, i) => ({ key, label: labels[i] ?? key }));
  }
  return state.teams.map((t) => ({ key: t.id, label: t.name }));
}

const SEAT_KEY = 'darts.remote.seat';
interface StoredSeat {
  tid: string;
  seat: string;
  /** The side's name (or every name for ALL), so a rematch with the same players keeps the seat. */
  label: string;
}
const labelOf = (sides: Side[], seat: string) => (seat === ALL ? sides.map((s) => s.label).join('|') : (sides.find((s) => s.key === seat)?.label ?? ''));

export function readSeat(state: TournamentState): string | null {
  try {
    const stored = JSON.parse(localStorage.getItem(SEAT_KEY) ?? 'null') as StoredSeat | null;
    if (!stored) return null;
    const sides = remoteSides(state);
    if (stored.seat !== ALL && !sides.some((s) => s.key === stored.seat)) return null;
    return stored.tid === state.meta?.id || stored.label === labelOf(sides, stored.seat) ? stored.seat : null;
  } catch {
    return null;
  }
}

export function writeSeat(state: TournamentState, seat: string | null) {
  try {
    if (seat === null) localStorage.removeItem(SEAT_KEY);
    else localStorage.setItem(SEAT_KEY, JSON.stringify({ tid: state.meta?.id ?? '', seat, label: labelOf(remoteSides(state), seat) } satisfies StoredSeat));
  } catch {
    // private mode: the phone just asks again next time
  }
}

interface SeatCtx {
  seat: string | null;
  choose: () => void;
}
const SeatContext = createContext<SeatCtx>({ seat: ALL, choose: () => undefined });

/** May this device enter darts for `side` (team id or player name)? Always yes when not remote. */
export function useMayScore(): (side: string | undefined) => boolean {
  const { seat } = useContext(SeatContext);
  return (side) => seat === ALL || (!!side && side === seat);
}

/** Remote matches: asks "who are you?" once per phone, then lets the scorer render. */
export function RemoteSeatGate({ state, children }: { state: TournamentState; children: ReactNode }) {
  const [seat, setSeat] = useState<string | null>(() => readSeat(state));
  if (!isRemote(state)) return <>{children}</>;
  const pick = (s: string | null) => {
    writeSeat(state, s);
    setSeat(s);
  };
  if (seat === null) return <SeatPicker state={state} onPick={pick} />;
  return <SeatContext.Provider value={{ seat, choose: () => pick(null) }}>{children}</SeatContext.Provider>;
}

/** Header button on a remote phone: shows who it scores for, tap to change. */
export function SeatBadge() {
  const { seat, choose } = useContext(SeatContext);
  const state = useTournamentState();
  if (!state || !isRemote(state) || seat === null) return null;
  const label = seat === ALL ? 'Everyone' : (remoteSides(state).find((s) => s.key === seat)?.label ?? seat);
  return (
    <Button size="sm" icon={Smartphone} onClick={choose} title="Change who this phone scores for">
      <span className="max-w-32 truncate">{label}</span>
    </Button>
  );
}

function SeatPicker({ state, onPick }: { state: TournamentState; onPick: (seat: string) => void }) {
  const [askAll, setAskAll] = useState(false);
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg-primary p-4 text-center">
      <Users size={40} className="text-accent-gold" aria-hidden />
      <h1 className="font-display text-3xl uppercase">Who are you?</h1>
      <p className="max-w-md text-text-muted">Remote play: this phone enters the darts of the side you pick. The others score on their own phones.</p>
      <div className="grid w-full max-w-md gap-3">
        {remoteSides(state).map((s) => (
          <Button key={s.key} size="lg" variant="primary" className="min-h-16 text-xl" onClick={() => onPick(s.key)}>
            I am {s.label}
          </Button>
        ))}
        <Button size="lg" onClick={() => setAskAll(true)}>
          Score for everyone (admin)
        </Button>
      </div>
      {askAll && (
        <AdminPinGate title="Score for everyone" confirmLabel="Score for everyone" onClose={() => setAskAll(false)} onConfirm={async () => onPick(ALL)}>
          This phone can then enter every player's darts, for example when someone's phone died.
        </AdminPinGate>
      )}
    </div>
  );
}
