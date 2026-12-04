import { Dices } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Notice } from '../../components/ui.tsx';
import { drawTeams, seatPlayer, type LibraryItem, type TeamSlot } from '../../engine/library.ts';

const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';

/** Build the teams from the library: by hand (one list per seat) or by a random draw of the ticked players. */
export function LibraryPicker({ library, slots, onChange }: { library: LibraryItem[]; slots: TeamSlot[]; onChange: (slots: TeamSlot[]) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const sorted = [...library].sort((a, b) => a.name.localeCompare(b.name));
  const players = sorted.filter((i) => i.kind === 'PLAYER');
  const teams = sorted.filter((i) => i.kind === 'TEAM');
  const seats = slots.length * (slots[0]?.playerIds.length ?? 0);
  const chosen = picked.filter((id) => players.some((p) => p.id === id));
  // A library team can only be used once.
  const setTeam = (t: number, teamId: string) => onChange(slots.map((s, i) => (i === t ? { ...s, teamId } : teamId && s.teamId === teamId ? { ...s, teamId: '' } : s)));
  useEffect(() => setPicked((p) => (p.length ? p : slots.flatMap((s) => s.playerIds).filter(Boolean))), [slots]);

  return (
    <div className="space-y-3">
      {players.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-text-muted">Random draw: tick who is playing ({chosen.length} of {seats} seats).</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {players.map((p) => (
              <label key={p.id} className="flex min-h-9 items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} />
                {p.name}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setPicked(players.map((p) => p.id))}>Tick all</Button>
            <Button size="sm" icon={Dices} disabled={!chosen.length || chosen.length > seats} onClick={() => onChange(drawTeams(slots, chosen))}>
              Draw teams randomly
            </Button>
          </div>
          {chosen.length > seats && <Notice>More players than seats: add teams or untick some.</Notice>}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {slots.map((slot, t) => (
          <div key={t} className="surface-elevated space-y-2 p-2">
            <select aria-label={`Library team ${t + 1}`} className={`${SELECT} font-semibold`} value={slot.teamId} onChange={(e) => setTeam(t, e.target.value)}>
              <option value="">Team {t + 1} (no saved team)</option>
              {teams.map((i) => (
                <option key={i.id} value={i.id}>{i.name}</option>
              ))}
            </select>
            {slot.playerIds.map((id, p) => (
              <select key={p} aria-label={`Team ${t + 1}, player ${p + 1}`} className={SELECT} value={id} onChange={(e) => onChange(seatPlayer(slots, t, p, e.target.value))}>
                <option value="">Player {p + 1}</option>
                {players.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
            ))}
          </div>
        ))}
      </div>
      <p className="text-xs text-text-muted">Picking a player who already sits elsewhere swaps the two seats.</p>
    </div>
  );
}

