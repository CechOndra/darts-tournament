import { ImagePlus, Play, Save, Shuffle, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { CheckoutRouteSetting } from '../../components/match/CheckoutRouteSetting.tsx';
import { IconPicker } from '../../components/admin/IconPicker.tsx';
import { RulesForm } from '../../components/admin/RulesForm.tsx';
import { Avatar, Button, Field, Modal, Notice, SegmentedControl, TextInput, Toggle } from '../../components/ui.tsx';
import { emptySlots, seatPlayer, type LibraryItem, type TeamSlot } from '../../engine/library.ts';
import { DART_SOUND_LABEL } from '../../engine/dartSounds.ts';
import { applyStageExtras, MAX_PRESETS, presetSlot, presetsOf, type MatchPreset, type StageExtras } from '../../engine/presets.ts';
import { MATCH_RULES, MAX_SIDE, oneOffSetup, TEAM_NAME_MAX } from '../../engine/oneOff.ts';
import { mergeRules } from '../../engine/reducer.ts';
import { buildTournament } from '../../engine/tournament.ts';
import { DART_SOUND_KINDS, MATCH_FORMATS, type FinishType, type GameRules, type HandSetup, type MatchFormat } from '../../engine/types.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { compressAvatarFromBust, compressFutPhoto } from '../../services/media/photoCompressor.ts';
import { createId, getClientId } from '../../services/transport/ids.ts';
import { createLiveMatch, randomPin } from '../../services/tournamentOps.ts';
import { HandSetupForm } from './HandSetupForm.tsx';
import { describeLibraryError } from './LibrarySection.tsx';

const SIDE_SIZES = Array.from({ length: MAX_SIDE }, (_, i) => i + 1);
const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';

/** Quick set-up of a one-off match from saved (or brand new) players. */
export function MatchSetup({ onStarted, onCancel }: { onStarted: (id: string, pin: string) => void; onCancel: () => void }) {
  const { api, hostToken, activeTournamentId } = useControl();
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [sizes, setSizes] = useState<[number, number]>([1, 1]);
  const [picks, setPicks] = useState<TeamSlot[]>([]);
  const [format, setFormat] = useState<MatchFormat>('BO3');
  const [rules, setRules] = useState<GameRules>(() => structuredClone(MATCH_RULES));
  const [ranked, setRanked] = useState(true);
  const [remote, setRemote] = useState(false);
  const [checkoutRoutes, setCheckoutRoutes] = useState<FinishType[]>();
  const [hand, setHand] = useState<HandSetup>();
  const [stage, setStage] = useState<StageExtras>({});
  const [presetName, setPresetName] = useState('');
  const [teamNames, setTeamNames] = useState<[string, string]>(['', '']);
  const [confirmTakeover, setConfirmTakeover] = useState(false);
  const { busy, error, run } = useAsyncAction();
  const uneven = sizes[0] !== sizes[1];
  const sides = emptySlots(picks, 2, MAX_SIDE).map((s, t) => ({ ...s, playerIds: s.playerIds.slice(0, sizes[t]) }));
  const players = library.filter((i) => i.kind === 'PLAYER').sort((a, b) => a.name.localeCompare(b.name));
  const ready = sides.every((s) => s.playerIds.every(Boolean));

  useEffect(() => {
    if (hostToken) api.listLibrary(hostToken).then(setLibrary, (err) => setLibraryError(describeLibraryError(err)));
  }, [api, hostToken]);

  /** A new player goes into the first empty seat. */
  const added = (item: LibraryItem) => {
    setLibrary((all) => [...all, item]);
    const t = sides.findIndex((s) => s.playerIds.includes(''));
    if (t !== -1) setPicks(seatPlayer(sides, t, sides[t]!.playerIds.indexOf(''), item.id));
  };

  const start = () => {
    setConfirmTakeover(false);
    void run(async () => {
      if (!hostToken) return;
      const id = `match-${createId().slice(0, 8).toLowerCase()}`;
      const pin = randomPin();
      const state = buildTournament(oneOffSetup({ id, createdAt: Date.now(), sides, library, format, rules, ranked, hand, teamNames }));
      if (checkoutRoutes) state.settings.visibility.checkoutRoutes = checkoutRoutes;
      applyStageExtras(state, stage);
      if (remote) state.meta = { ...state.meta!, remote };
      await createLiveMatch(api, hostToken, state, pin, getClientId());
      onStarted(id, pin);
    }, describeControlError);
  };

  const presets = presetsOf(library);
  const apply = (p: MatchPreset) => {
    setSizes([p.perSide, p.perSide2 ?? p.perSide]);
    setFormat(p.format);
    setRules(structuredClone(p.rules));
    setRanked(p.ranked);
    setHand(p.hand && structuredClone(p.hand));
    setCheckoutRoutes(p.checkoutRoutes && [...p.checkoutRoutes]);
    setStage(structuredClone(p.stage));
  };
  const savePreset = () => {
    const name = presetName.trim();
    const slot = presetSlot(presets, name);
    if (!hostToken || !name || slot.full) return;
    const preset: MatchPreset = structuredClone({ perSide: sizes[0], ...(uneven && { perSide2: sizes[1] }), format, rules, ranked, hand, checkoutRoutes, stage });
    const item: LibraryItem = { id: slot.id ?? createId('lib'), kind: 'PRESET', name, preset };
    void run(async () => {
      await api.saveLibrary(hostToken, [item]);
      setLibrary((all) => [...all.filter((i) => i.id !== item.id), item]);
      setPresetName('');
    }, describeControlError);
  };
  const removePreset = (id: string) =>
    void run(async () => {
      if (!hostToken) return;
      await api.deleteLibraryItem(hostToken, id);
      setLibrary((all) => all.filter((i) => i.id !== id));
    }, describeControlError);

  /** Deals the seated players randomly over all seats. */
  const shuffle = () => {
    const ids = sides.flatMap((s) => s.playerIds).filter(Boolean);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    let k = 0;
    setPicks(sides.map((s) => ({ ...s, playerIds: s.playerIds.map((id) => (id ? ids[k++]! : id)) })));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (activeTournamentId) setConfirmTakeover(true);
    else start();
  };

  return (
    <div className="space-y-6">
      <fieldset className="space-y-2">
        <legend className="mb-1 font-display text-sm tracking-widest text-text-muted uppercase">Presets ({presets.length}/{MAX_PRESETS})</legend>
        {presets.length === 0 && <p className="text-sm text-text-muted">Set the match up below, name it here and save it. Next time one tap fills in all the settings.</p>}
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <span key={p.id} className="flex items-center overflow-hidden rounded-md border border-border-subtle">
              <button type="button" className="min-h-11 bg-bg-elevated px-3 text-sm font-semibold" onClick={() => apply(p.preset)}>
                {p.name}
              </button>
              <button type="button" aria-label={`Delete preset ${p.name}`} className="min-h-11 bg-bg-elevated px-2 text-text-muted" onClick={() => removePreset(p.id)}>
                <Trash2 size={16} aria-hidden />
              </button>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TextInput aria-label="Preset name" placeholder="Preset name" maxLength={30} className="w-48!" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
          <Button icon={Save} disabled={!presetName.trim() || presetSlot(presets, presetName).full} busy={busy} onClick={savePreset}>
            Save current settings
          </Button>
          {presetSlot(presets, presetName).full && <span className="text-xs text-text-muted">Full: delete one, or reuse a name to overwrite it.</span>}
        </div>
      </fieldset>

      <Field label="Players per side">
        {() => (
          <SegmentedControl
            ariaLabel="Players per side"
            value={uneven ? 0 : sizes[0]}
            options={SIDE_SIZES.map((n) => ({ value: n, label: `${n}v${n}` }))}
            onChange={(n) => setSizes([n, n])}
          />
        )}
      </Field>

      {uneven && (
        <Notice tone="info">
          Uneven match, {sizes[0]}v{sizes[1]}: the sides still take turns, so players on the smaller side throw more often. It always counts as a fun match.
        </Notice>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {sides.map((side, t) => (
          <div key={t} className="surface-elevated space-y-2 p-3">
            <p className="font-display text-sm tracking-widest text-text-muted uppercase">Side {t + 1}</p>
            <SegmentedControl
              ariaLabel={`Players on side ${t + 1}`}
              value={sizes[t]!}
              options={SIDE_SIZES.map((n) => ({ value: n, label: n === 1 ? '1 player' : String(n) }))}
              onChange={(n) => setSizes((all) => (t === 0 ? [n, all[1]] : [all[0], n]))}
            />
            <TextInput
              aria-label={`Side ${t + 1} team name`}
              placeholder="Team name (default: nicknames)"
              maxLength={TEAM_NAME_MAX}
              value={teamNames[t]}
              onChange={(e) => setTeamNames((n) => (t === 0 ? [e.target.value, n[1]] : [n[0], e.target.value]))}
            />
            {side.playerIds.map((id, p) => (
              <div key={p} className="flex items-center gap-2">
                <Avatar name={players.find((i) => i.id === id)?.name ?? '?'} src={players.find((i) => i.id === id)?.avatarDataUrl ?? null} size={40} />
                <select aria-label={`Side ${t + 1}, player ${p + 1}`} className={SELECT} value={id} onChange={(e) => setPicks(seatPlayer(sides, t, p, e.target.value))}>
                  <option value="">Choose a player</option>
                  {players.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        ))}
      </div>
      <Button icon={Shuffle} onClick={shuffle} disabled={sides.flatMap((s) => s.playerIds).filter(Boolean).length < 2}>
        Shuffle players between the sides
      </Button>
      {libraryError && <Notice>{libraryError}</Notice>}
      <NewPlayer taken={players.map((p) => p.name)} onAdded={added} onError={setLibraryError} />

      <form onSubmit={submit} className="space-y-6" aria-label="Start match">
        <Field label="Match length">
          {() => <SegmentedControl ariaLabel="Match length" value={format} options={MATCH_FORMATS.map((f) => ({ value: f, label: f }))} onChange={setFormat} />}
        </Field>
        <RulesForm noSeeds value={rules} onPatch={(patch) => setRules((r) => mergeRules(r, patch))} />
        <HandSetupForm value={hand} onChange={setHand} />
        <CheckoutRouteSetting value={checkoutRoutes} onChange={setCheckoutRoutes} />
        <fieldset className="space-y-1">
          <legend className="mb-1 font-display text-sm tracking-widest text-text-muted uppercase">Stage extras</legend>
          <Toggle label="Dartboard on Stage" description="A drawn board between the sides, with this visit's darts and the checkout." checked={stage.board === true} onChange={(board) => setStage((x) => ({ ...x, board }))} />
          <Toggle label="Win song" description="Plays when the match is won." checked={stage.winSong !== false} onChange={(winSong) => setStage((x) => ({ ...x, winSong }))} />
          <Toggle label="Game-on sound" description="Plays when the match starts." checked={stage.gameOn !== false} onChange={(gameOn) => setStage((x) => ({ ...x, gameOn }))} />
          <Toggle label="Leg-win sound" description="A short sound when a leg is won but the match goes on." checked={stage.legSong !== false} onChange={(legSong) => setStage((x) => ({ ...x, legSong }))} />
          <Toggle label="Score caller" description="The stage announces every visit." checked={stage.scoreCaller !== false} onChange={(scoreCaller) => setStage((x) => ({ ...x, scoreCaller }))} />
          <Toggle label="Caller: you require..." checked={stage.callRequire !== false} disabled={stage.scoreCaller === false} onChange={(callRequire) => setStage((x) => ({ ...x, callRequire }))} />
          <Toggle label="Caller: next player" checked={stage.callNext !== false} disabled={stage.scoreCaller === false} onChange={(callNext) => setStage((x) => ({ ...x, callNext }))} />
          <Toggle label="Memes on the stage" checked={stage.memes !== false} onChange={(memes) => setStage((x) => ({ ...x, memes }))} />
          {DART_SOUND_KINDS.map((k) => (
            <Toggle
              key={k}
              label={`Dart sound: ${DART_SOUND_LABEL[k].name}`}
              checked={stage.dartSounds?.includes(k) === true}
              onChange={(on) => setStage((x) => ({ ...x, dartSounds: on ? [...(x.dartSounds ?? []), k] : (x.dartSounds ?? []).filter((d) => d !== k) }))}
            />
          ))}
        </fieldset>
        <Toggle label="Ranked match" description="Ranked matches will count in player history and head-to-head. Off = just for fun." checked={ranked && !uneven} disabled={uneven} onChange={setRanked} />
        <Toggle label="Remote play" description="Players at different boards: each phone opens the scorer link, types the scorer PIN and scores only its own turns." checked={remote} onChange={setRemote} />
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" icon={Play} busy={busy} disabled={!ready}>
            Start match
          </Button>
        </div>
      </form>

      {confirmTakeover && (
        <Modal
          title="Switch the screens to this match?"
          onClose={() => setConfirmTakeover(false)}
          footer={
            <>
              <Button onClick={() => setConfirmTakeover(false)}>Cancel</Button>
              <Button variant="primary" onClick={start}>Start match</Button>
            </>
          }
        >
          <p>Something else is live now. The stage, scorer and guest phones will switch to this match. Nothing is deleted: press "Set Live" on the other one to go back.</p>
        </Modal>
      )}
    </div>
  );
}

/** Name, optional nickname, and an icon or a photo. Saved to the player library. */
function NewPlayer({ taken, onAdded, onError }: { taken: string[]; onAdded: (item: LibraryItem) => void; onError: (message: string | null) => void }) {
  const { api, hostToken } = useControl();
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [icon, setIcon] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const exists = taken.some((t) => t.toLocaleLowerCase() === name.trim().toLocaleLowerCase());

  const add = async () => {
    if (!hostToken || !name.trim() || exists || saving) return;
    setSaving(true);
    onError(null);
    try {
      const item: LibraryItem = {
        id: createId('lib'),
        kind: 'PLAYER',
        name: name.trim(),
        ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
        ...(photo ? { futPhotoDataUrl: await compressFutPhoto(photo), avatarDataUrl: await compressAvatarFromBust(photo) } : {}),
        // A chosen icon is the profile picture, even when there is also a photo.
        ...(icon ? { avatarDataUrl: icon, ownProfile: true } : {}),
      };
      await api.saveLibrary(hostToken, [item]);
      onAdded(item);
      setName('');
      setNickname('');
      setIcon(null);
      setPhoto(null);
    } catch (err) {
      onError(describeLibraryError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-display text-sm tracking-widest text-text-muted uppercase">Someone new</legend>
      <div className="flex flex-wrap items-center gap-2">
        <TextInput aria-label="New player name" placeholder="Name" maxLength={40} className="w-48!" value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput aria-label="New player nickname" placeholder="Nickname (optional)" maxLength={20} className="w-48!" value={nickname} onChange={(e) => setNickname(e.target.value)} />
        {icon && <Avatar name={name || '?'} src={icon} size={40} />}
        <IconPicker kind="player" label="Icon" onPick={setIcon} />
        <label className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border-subtle bg-bg-elevated px-3 text-sm ${photo ? 'text-accent-gold' : ''}`}>
          <ImagePlus size={16} aria-hidden />
          {photo ? 'Photo chosen' : 'Photo'}
          <input key={photo ? 'set' : 'empty'} type="file" accept="image/*" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
        <Button icon={UserPlus} busy={saving} disabled={!name.trim() || exists} onClick={() => void add()}>
          Add player
        </Button>
      </div>
      {exists && <p className="text-sm text-text-muted">That name is already saved: pick it in the lists above.</p>}
    </fieldset>
  );
}
