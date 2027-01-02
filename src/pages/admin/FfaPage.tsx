import { ArrowDown, ArrowUp, Radio, Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Field, Modal, Notice, SegmentedControl, TextInput, Toggle } from '../../components/ui.tsx';
import { FFA_STAGE_OPTIONS } from '../../components/admin/labels.ts';
import { FFA_MAX_PLAYERS, newFfa, shuffled } from '../../engine/ffa.ts';
import { LUDO_POINTS, LUDO_SAFE, type FfaGameType } from '../../engine/ffaGames.ts';
import { KILLER_LIVES } from '../../engine/killer.ts';
import { BossSetup, DEFAULT_BOSS, DEFAULT_KILLER, KillerSetup } from './FfaRules.tsx';
import type { LibraryItem } from '../../engine/library.ts';
import { createEmptyState } from '../../engine/state.ts';
import { DEFAULT_DART_SOUNDS, FINISH_TYPES, type CheckoutMode, type FfaStageLook } from '../../engine/types.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { createLiveMatch, randomPin } from '../../services/tournamentOps.ts';
import { createId, getClientId } from '../../services/transport/ids.ts';
import { describeLibraryError } from './LibrarySection.tsx';

const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';
const GUEST = '';
interface Seat { id: string; guest: string; start?: number; out?: CheckoutMode }
const OUTS: { value: CheckoutMode; label: string }[] = [
  { value: 'DOUBLE_OUT', label: 'Double out' },
  { value: 'SINGLE_DOUBLE_OUT', label: 'Single or double out' },
  { value: 'STRAIGHT_OUT', label: 'Single out (any dart)' },
];

const GAMES: { value: 'X01' | FfaGameType; label: string; rules: string }[] = [
  { value: 'X01', label: 'X01', rules: 'Count down from the starting score to exactly 0.' },
  { value: 'KILLER', label: 'Killer', rules: `Everyone gets a random number and some lives (${KILLER_LIVES} in the classic game). Hit your own number to become a killer, then hit the others' numbers: each hit takes a life. The last one alive wins.` },
  { value: 'LUDO', label: 'Ludo', rules: `Count up to the target. Land on a score with the same last two digits as another player (145 and 245) and that player goes back to 0 and you get a point. Reach or pass the target, or get ${LUDO_POINTS} points, to win.` },
  { value: 'BOSS', label: 'Monster (co-op)', rules: 'Everybody together against a monster. Before a fight a dart chooses your weapon. Every point is damage, and the weak spot counts three times. The monster aims at you before your turn: hit a blue number to dodge, or take a shield that stops the attack. A double dodges twice and a triple three times: what is left over is kept for the next attacks. Dark magic is different: only a magic shield stops it, and the dart after it says how much. The lines on its health show where it gets angry, and every monster does something else then, so think before your last dart. Every monster has its own trick, and it comes without a warning: one locks your numbers, one poisons you, one flies away. Big attacks build up, and only enough damage in time stops them. Without health you are down until somebody hits a heart. You lose when everybody is down. The stage screen shows what every number does.' },
  { value: 'TENNIS', label: 'Tennis', rules: 'Two players, three darts per turn. The server hits any of 15 to 20 or the bull, and the receiver has to hit the same number. From then on the number goes up by one with every hit: the server needs one higher, then the receiver one higher than that, and so on (bull after 20, 15 after the bull). Miss with all three darts and the other player gets the point: 15, 30, 40, game, with deuce and advantage. Any part of the number counts, unless you turn on respect below. The serve changes every game.' },
];

/** Host-only setup of a free-for-all: 2-8 players, each for themselves. Scored on the scorer tablet or right here in the admin. */
export function FfaPage({ onStarted }: { onStarted: (id: string, pin: string) => void }) {
  const { api, hostToken, activeTournamentId } = useControl();
  const { busy, error, run } = useAsyncAction();
  const [confirmTakeover, setConfirmTakeover] = useState(false);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // One entry per seat: a library player id, or GUEST with a typed name.
  const [seats, setSeats] = useState<Seat[]>([{ id: GUEST, guest: '' }, { id: GUEST, guest: '' }, { id: GUEST, guest: '' }]);
  const [game, setGame] = useState<'X01' | FfaGameType>('X01');
  const [doublesOnly, setDoublesOnly] = useState(false);
  const [killer, setKiller] = useState(DEFAULT_KILLER);
  const [boss, setBoss] = useState(DEFAULT_BOSS);
  const [houseKills, setHouseKills] = useState<'NO' | 'NO_POINT' | 'POINT'>('NO');
  const [lastOnDouble, setLastOnDouble] = useState(false);
  const [doublePoints, setDoublePoints] = useState(1);
  const [triplePoints, setTriplePoints] = useState(1);
  const [respectDarts, setRespectDarts] = useState(0);
  const [sets, setSets] = useState(1);
  const x01 = game === 'X01';
  const tennis = game === 'TENNIS';
  const maxPlayers = tennis ? 2 : FFA_MAX_PLAYERS;
  const unit = tennis ? 'game' : 'leg';
  const [handicaps, setHandicaps] = useState(false);
  const [startingScore, setStartingScore] = useState<301 | 501 | 701>(501);
  const [ludoTarget, setLudoTarget] = useState(500);
  const [mode, setMode] = useState<CheckoutMode>('DOUBLE_OUT');
  const [legs, setLegs] = useState(1);
  // Not chosen = three players finish when four or more play, else only the winner.
  const [chosenPlaces, setPlaces] = useState<number | null>(null);
  const places = Math.min(chosenPlaces ?? (seats.length >= 4 ? 3 : 1), seats.length - 1);
  const [spinSeconds, setSpinSeconds] = useState('5');
  const [starts, setStarts] = useState<'LIST' | 'WHEEL' | 'BULL'>('LIST');
  const [ranked, setRanked] = useState(true);
  // The fun extras: all on unless switched off here (or later, live, in the game's admin page).
  const [look, setLook] = useState<FfaStageLook>('BOARD');
  const [photos, setPhotos] = useState(true);
  const [routes, setRoutes] = useState(true);
  const [memes, setMemes] = useState(true);
  const [sounds, setSounds] = useState(true);
  const [caller, setCaller] = useState(true);
  const [winSong, setWinSong] = useState(true);
  const [legSong, setLegSong] = useState(true);
  const [gameOn, setGameOn] = useState(true);
  const [remote, setRemote] = useState(false);
  const [callNext, setCallNext] = useState(true);

  useEffect(() => {
    if (hostToken) api.listLibrary(hostToken).then(setLibrary, (err) => setLoadError(describeLibraryError(err)));
  }, [api, hostToken]);

  const players = library.filter((i) => i.kind === 'PLAYER').sort((a, b) => a.name.localeCompare(b.name));
  const chosen = seats.map((s) => players.find((p) => p.id === s.id));
  const names = seats.map((s, i) => chosen[i]?.name ?? (s.guest.trim() || `Player ${i + 1}`));
  const clash = new Set(names).size !== names.length;
  const move = (i: number, by: -1 | 1) => setSeats((all) => {
    const next = [...all];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    return next;
  });
  const shuffleSeats = () => setSeats((all) => shuffled(all.length).map((i) => all[i]!));
  const setSeat = (i: number, patch: Partial<Seat>) => setSeats((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const goLive = () => {
    setConfirmTakeover(false);
    void run(async () => {
      if (!hostToken) return;
      const id = `match-${createId().slice(0, 8).toLowerCase()}`;
      const pin = randomPin();
      const base = createEmptyState();
      const ffa = newFfa({ ...(!x01 && { game }), ...(game === 'KILLER' && { numbers: shuffled(20).slice(0, names.length).map((k) => k + 1), doublesOnly, killer: { ...killer, lives: killer.lives || 1 } }), ...(game === 'BOSS' && { boss: { ...boss, lives: boss.lives || 1 } }), ...((game === 'KILLER' || game === 'BOSS') && { seed: Math.floor(Math.random() * 2 ** 31) }), ...(game === 'LUDO' && { killFrom30: houseKills === 'NO', houseNoPoint: houseKills === 'NO_POINT', lastOnDouble, doublePoints, triplePoints }), ...(tennis && { respectDarts, setsToWin: sets }), names, startingScore: game === 'LUDO' ? ludoTarget : startingScore, mode, legsToWin: game === 'BOSS' ? 1 : legs, places: x01 ? places : undefined, ...(x01 && handicaps && { starts: seats.map((s) => s.start ?? null), outs: seats.map((s) => s.out ?? null) }), ids: chosen.map((p) => p?.id ?? ''), nicknames: chosen.map((p) => p?.nickname ?? ''), avatars: chosen.map((p) => p?.avatarDataUrl ?? null), photos, bullStart: starts === 'BULL' || undefined, wheel: starts === 'WHEEL' || undefined, wheelSeconds: starts === 'WHEEL' ? Math.min(30, Math.max(2, Number(spinSeconds) || 5)) : undefined });
      const state = {
        ...base,
        meta: { id, name: names.join(', '), createdAt: Date.now(), kind: 'FFA' as const, ranked: x01 && ranked, remote: remote || undefined },
        settings: {
          ...base.settings,
          visibility: { ...base.settings.visibility, checkoutRoutes: routes ? [...FINISH_TYPES] : [], dartSounds: sounds ? [...DEFAULT_DART_SOUNDS] : [], scoreCaller: caller, winSong, legSong, gameOn, callNext, ffaStage: look },
          memes: { ...base.settings.memes, enabled: memes },
        },
        ffa,
      };
      await createLiveMatch(api, hostToken, state, pin, getClientId());
      onStarted(id, pin);
    }, describeControlError);
  };

  return (
    <div className="space-y-6">
      {loadError && <Notice>{loadError}</Notice>}
      <p className="text-sm text-text-muted">Everyone plays for themselves, on one board (or together against a monster). The starter rotates each leg. The tablet scores it (you get a PIN), or you score it right here. The stage screen is optional.</p>
      <Field label="Game" hint={GAMES.find((g) => g.value === game)!.rules}>
        {() => <SegmentedControl ariaLabel="Game" value={game} options={GAMES} onChange={(g) => {
          setGame(g);
          if (g !== 'TENNIS') setLegs((n) => Math.min(n, 4));
          if (g === 'TENNIS') setSeats((all) => all.slice(0, 2));
        }} />}
      </Field>
      <div className="space-y-2">
        {seats.map((s, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-sm text-text-muted">Player {i + 1}</span>
            <select aria-label={`Player ${i + 1}`} className={`${SELECT} max-w-60`} value={s.id} onChange={(e) => setSeat(i, { id: e.target.value })}>
              <option value={GUEST}>Guest (type a name)</option>
              {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {s.id === GUEST && <TextInput aria-label={`Guest name ${i + 1}`} className="max-w-48!" maxLength={20} placeholder={`Player ${i + 1}`} value={s.guest} onChange={(e) => setSeat(i, { guest: e.target.value })} />}
            {x01 && handicaps && <>
              <select aria-label={`Player ${i + 1} starts from`} className={`${SELECT} max-w-36`} value={s.start ?? ''} onChange={(e) => setSeat(i, { start: Number(e.target.value) || undefined })}>
                <option value="">Starts at {startingScore}</option>
                {[101, 201, 301, 401, 501, 601, 701].filter((n) => n !== startingScore || n === s.start).map((n) => <option key={n} value={n}>Starts at {n}</option>)}
              </select>
              <select aria-label={`Player ${i + 1} finishes with`} className={`${SELECT} max-w-52`} value={s.out ?? ''} onChange={(e) => setSeat(i, { out: (e.target.value || undefined) as CheckoutMode | undefined })}>
                <option value="">Same finish as the game</option>
                {OUTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </>}
            <Button size="sm" icon={ArrowUp} aria-label={`Move player ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)} />
            <Button size="sm" icon={ArrowDown} aria-label={`Move player ${i + 1} down`} disabled={i === seats.length - 1} onClick={() => move(i, 1)} />
            {seats.length > 2 && <Button size="sm" variant="ghost" onClick={() => setSeats((all) => all.filter((_, j) => j !== i))}>Remove</Button>}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {seats.length < maxPlayers && <Button size="sm" onClick={() => setSeats((all) => [...all, { id: GUEST, guest: '' }])}>Add player</Button>}
          <Button size="sm" icon={Shuffle} onClick={shuffleSeats}>Shuffle order</Button>
        </div>
        {x01 && <Toggle label="Handicaps" description="Give players their own starting score or finish, for example 401 with double out while the rest play 301 with single out." checked={handicaps} onChange={setHandicaps} />}
        {clash && <Notice tone="danger">Two players have the same name. Pick different players or type different names.</Notice>}
        {!x01 && <p className="text-xs text-text-muted">Only X01 games count in the statistics.</p>}
        {x01 && seats.some((s) => s.id === GUEST) && <p className="text-xs text-text-muted">Guests have no pictures and are not tracked in the statistics. Pick library players for that.</p>}
      </div>
      <Field label="Throwing order">{() => <SegmentedControl ariaLabel="Throwing order" value={starts} options={[{ value: 'LIST', label: 'As listed' }, { value: 'WHEEL', label: 'Fortune wheel' }, { value: 'BULL', label: 'Bull-off' }]} onChange={setStarts} />}</Field>
      {starts === 'WHEEL' && (
        <div className="space-y-2">
          <Field label="Seconds per spin (2-30)">{() => <TextInput aria-label="Seconds per spin" inputMode="numeric" className="w-24!" value={spinSeconds} onChange={(e) => setSpinSeconds(e.target.value.replace(/\D/g, ''))} />}</Field>
          <p className="text-sm text-text-muted">Each spin gives the next place in the order. At any point, after the first spin, you can skip the rest and the remaining places are dealt randomly.</p>
        </div>
      )}
      {starts === 'BULL' && <p className="text-sm text-text-muted">Everyone throws one dart at the bull, in the listed order. The closest throws first, the next closest second, and so on. Level darts throw again. AutoDarts places the darts by itself, or tap them on the scorer.</p>}
      {game === 'LUDO' && <Field label="Play to">{() => <SegmentedControl ariaLabel="Play to" value={ludoTarget} options={[300, 400, 500, 600, 700].map((n) => ({ value: n, label: String(n) }))} onChange={setLudoTarget} />}</Field>}
      {game === 'LUDO' && (
        <div className="space-y-4">
          <Field label="Kills from the house" hint={`Players on 0-${LUDO_SAFE - 1} are in the house (green) and always safe. Can they send others back from there, for example 7 hits 407?`}>
            {() => <SegmentedControl ariaLabel="Kills from the house" value={houseKills} options={[{ value: 'NO', label: `No, only from ${LUDO_SAFE}` }, { value: 'NO_POINT', label: 'Yes, but no point' }, { value: 'POINT', label: 'Yes, with a point' }]} onChange={setHouseKills} />}
          </Field>
          <Field label="Kill with a double" hint="The 50 bull counts as a double.">{() => <SegmentedControl ariaLabel="Kill with a double" value={doublePoints} options={[1, 2].map((n) => ({ value: n, label: n === 1 ? '1 point' : '2 points' }))} onChange={setDoublePoints} />}</Field>
          <Field label="Kill with a triple">{() => <SegmentedControl ariaLabel="Kill with a triple" value={triplePoints} options={[1, 2].map((n) => ({ value: n, label: n === 1 ? '1 point' : '2 points' }))} onChange={setTriplePoints} />}</Field>
          <Toggle label="Last kill on a double" description={`You can only get the ${LUDO_POINTS}th point when the dart is a double or the 50 bull. With any other dart the player still goes back to 0, but you stay on ${LUDO_POINTS - 1}.`} checked={lastOnDouble} onChange={setLastOnDouble} />
        </div>
      )}
      {x01 && <Field label="Start from">{() => <SegmentedControl ariaLabel="Start from" value={startingScore} options={([301, 501, 701] as const).map((n) => ({ value: n, label: String(n) }))} onChange={setStartingScore} />}</Field>}
      {game === 'KILLER' && <Field label="Which hits count">{() => <SegmentedControl ariaLabel="Which hits count" value={doublesOnly ? 'D' : 'ANY'} options={[{ value: 'ANY', label: 'Any part of the number' }, { value: 'D', label: 'Doubles only (harder)' }]} onChange={(v) => setDoublesOnly(v === 'D')} />}</Field>}
      {game === 'KILLER' && <KillerSetup rules={killer} doublesOnly={doublesOnly} onChange={setKiller} />}
      {game === 'BOSS' && <BossSetup rules={boss} onChange={setBoss} />}
      {x01 && <Field label="Finish with">{() => <SegmentedControl ariaLabel="Finish with" value={mode} options={OUTS} onChange={setMode} />}</Field>}
      {tennis && (
        <>
          <Field label="Respect doubles and triples" hint={respectDarts ? `After a double or triple, ${respectDarts === 3 ? 'the next player has to hit the same ring with all three darts: a single never counts' : `the next player's first ${respectDarts > 1 ? `${respectDarts} darts have` : 'dart has'} to hit the same ring, then any part of the number counts`}. Serves too. The bull has no triple: the 50 is needed there.` : 'Any part of the number always counts.'}>
            {() => <SegmentedControl ariaLabel="Respect doubles and triples" value={respectDarts} options={[0, 1, 2, 3].map((n) => ({ value: n, label: n ? `${n} dart${n > 1 ? 's' : ''}` : 'Off' }))} onChange={setRespectDarts} />}
          </Field>
          <Field label="Sets to win the match">{() => <SegmentedControl ariaLabel="Sets to win the match" value={sets} options={[1, 2, 3].map((n) => ({ value: n, label: `${n} set${n > 1 ? 's' : ''}` }))} onChange={setSets} />}</Field>
        </>
      )}
      {game !== 'BOSS' && <Field label={tennis ? 'Games to win a set' : 'First to'}>{() => <SegmentedControl ariaLabel={`${unit}s to win`} value={legs} options={(tennis ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4]).map((n) => ({ value: n, label: `${n} ${unit}${n > 1 ? 's' : ''}` }))} onChange={setLegs} />}</Field>}
      {x01 && seats.length > 2 && (
        <Field label="Each leg goes on until" hint="The first to finish wins the leg, the others play for places. The scorer can end the leg any time after that, or play on for one more place.">
          {() => <SegmentedControl ariaLabel="Each leg goes on until" value={places} options={Array.from({ length: seats.length - 1 }, (_, i) => ({ value: i + 1, label: i ? `${i + 1} finish` : 'Somebody wins' }))} onChange={setPlaces} />}
        </Field>
      )}
      {/* The monster game has a stage of its own. */}
      {game !== 'BOSS' && <Field label="Stage layout" hint="You can switch it during the game too.">{() => <SegmentedControl ariaLabel="Stage layout" value={look} options={FFA_STAGE_OPTIONS} onChange={setLook} />}</Field>}
      <fieldset className="space-y-1">
        <legend className="mb-1 font-display text-sm tracking-widest text-text-muted uppercase">Extras</legend>
        {x01 && <Toggle label="Counts in statistics" description="Off = just for fun: it stays out of the free-for-all statistics by default." checked={ranked} onChange={setRanked} />}
        <Toggle label="Remote play" description="Players at different boards: each phone opens the scorer link, types the scorer PIN and scores only its own turns." checked={remote} onChange={setRemote} />
        <Toggle label="Player pictures" description="Show each library player's picture on the screens." checked={photos} onChange={setPhotos} />
        {x01 && <Toggle label="Checkout routes" description="Suggest the finish for a player who is in range." checked={routes} onChange={setRoutes} />}
        <Toggle label={tennis ? 'Point animations' : game === 'KILLER' || game === 'BOSS' ? 'Animations and memes' : 'Memes'} description={tennis ? 'Aces, great shots, failed serves, the net and out, big on the stage.' : 'The stage meme pop-ups (180, bust, and so on). Which ones are on follows your normal meme settings.'} checked={memes} onChange={setMemes} />
        <Toggle label={tennis ? 'Ball sounds' : 'Dart sounds'} description={tennis ? 'The ball being hit, the net, and the crowd.' : 'A sound for treble, double, bull and miss darts.'} checked={sounds} onChange={setSounds} />
        <Toggle label="Win song" description="Plays for the winner, and for everyone who finishes while playing for places." checked={winSong} onChange={setWinSong} />
        <Toggle label="Game-on sound" description="Plays when the first dart is thrown." checked={gameOn} onChange={setGameOn} />
        <Toggle label="Leg-win sound" description="A short sound when a leg is won but the game goes on." checked={legSong} onChange={setLegSong} />
        <Toggle label="Score caller" description="Announces each visit's score and the finish." checked={caller} onChange={setCaller} />
        <Toggle label="Caller: next player" description="Names who throws next after each visit." checked={callNext} disabled={!caller} onChange={setCallNext} />
      </fieldset>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" icon={Radio} busy={busy} disabled={clash} onClick={() => (activeTournamentId ? setConfirmTakeover(true) : goLive())}>Start game</Button>
      {confirmTakeover && (
        <Modal
          title="Switch the screens to this game?"
          onClose={() => setConfirmTakeover(false)}
          footer={
            <>
              <Button onClick={() => setConfirmTakeover(false)}>Cancel</Button>
              <Button variant="primary" onClick={goLive}>Start game</Button>
            </>
          }
        >
          <p>Something else is live now. The stage, scorer and guest phones will switch to this game. Nothing is deleted: press "Set Live" on the other one to go back.</p>
        </Modal>
      )}
    </div>
  );
}
