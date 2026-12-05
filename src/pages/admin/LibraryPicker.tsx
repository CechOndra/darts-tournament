import { Dices, IdCard, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Modal, Notice, TextInput } from '../../components/ui.tsx';
import { drawTeams, seatPlayer, type LibraryItem, type TeamSlot } from '../../engine/library.ts';
import { PhotoHelp } from './PhotoHelp.tsx';

const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';

/** Build the teams from the library: by hand (one list per seat) or by a random draw of the ticked players. */
export function LibraryPicker({
  library,
  slots,
  onChange,
  onAdd,
}: {
  library: LibraryItem[];
  slots: TeamSlot[];
  onChange: (slots: TeamSlot[]) => void;
  /** Save a new player to the library; resolves to its id, or null if it failed. */
  onAdd: (name: string, photo: File | null, samePerson?: LibraryItem) => Promise<string | null>;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [adding, setAdding] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const [clash, setClash] = useState<LibraryItem | null>(null);

  const add = async (answer?: 'same' | 'other') => {
    if (!name.trim() || adding) return;
    const known = library.find((i) => i.kind === 'PLAYER' && i.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
    if (known && !answer) return setClash(known); // ask first: a photo must never land on the wrong person
    setClash(null);
    setAdding(true);
    const id = await onAdd(name.trim(), photo, answer === 'same' ? known : undefined);
    setAdding(false);
    if (!id) return;
    setPicked((p) => (p.includes(id) ? p : [...p, id]));
    setName('');
    setPhoto(null);
    if (photoRef.current) photoRef.current.value = '';
  };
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
      <div className="flex flex-wrap items-center gap-2">
        <TextInput
          aria-label="New player name"
          placeholder="New player: name"
          maxLength={40}
          className="w-56!"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault(); // Enter must add the player, not create the tournament.
            void add();
          }}
        />
        <Button size="sm" icon={IdCard} title="Player photo (head and shoulders), optional" className={photo ? 'text-accent-gold' : ''} onClick={() => photoRef.current?.click()}>
          {photo ? 'Photo chosen' : 'Photo'}
        </Button>
        <Button size="sm" icon={UserPlus} busy={adding} disabled={!name.trim()} onClick={() => void add()}>
          Add
        </Button>
        {clash && (
          <Modal
            title="This name is already in the library"
            onClose={() => setClash(null)}
            footer={
              <>
                <Button onClick={() => void add('same')}>Same person{photo ? ' (replace photo)' : ''}</Button>
                <Button variant="primary" onClick={() => void add('other')}>Someone else</Button>
              </>
            }
          >
            <p>Is the new "{clash.name}" the same person, or someone else with the same name? Someone else is saved with a number after the name, which you can change in the library.</p>
          </Modal>
        )}
        <PhotoHelp />
        <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
      </div>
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

