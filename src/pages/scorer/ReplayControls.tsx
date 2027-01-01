import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../../components/ui.tsx';
import { DeleteTrebles } from '../../components/match/DeleteTrebles.tsx';
import { ClipRow } from '../../components/match/ClipRow.tsx';
import { SharedClips, useShareToken } from '../../components/match/SharedClips.tsx';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useHighlights } from '../../hooks/useHighlights.ts';
import { describeControlError } from '../../services/control/index.ts';
import { useTournamentState, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { Composition, MicLevel, PlayerFocus } from './ReplaySettings.tsx';
import { layouts, type Layout, type Corner } from '../../services/replayLayout.ts';
import { clipStore, phoneVideo, recordReplay, replayChannel, type Clip } from '../../services/replay.ts';
import { canUseFolder, chooseFolder, fileClips, forgetFolder, savedFolder, saveReel, type ClipFolder } from '../../services/clipFolder.ts';
import { dartStands, lastDartId, MOMENTS, replayMoment, type MomentKind } from '../../services/replayMoment.ts';
import { ffaView } from '../../engine/ffa.ts';
import type { BullDart } from '../../engine/bullOff.ts';
import { validMarks, type Point } from '../../services/replayZoom.ts';
import { ZoomSetup } from './ZoomSetup.tsx';
import { matchMovie, MOVIE_CLIPS, reelClips } from '../../services/replayReel.ts';
import { ReplayScreen } from '../stage/ReplayScreen.tsx';
import { closeUpOf, instantReplay, withCloseUps, CHEER_SECONDS, CLIP_SECONDS, DART_SECONDS, LENGTHS, RATES, PREFS_KEY, REACTION_SECONDS, savedPrefs, VISITS, type Playback, type ReplayPrefs } from '../../services/replayPlayback.ts';

const angles = ['0', '1', '2'];
/** `marks`: the board's four points per angle, for zooming in on a dart. */
type AnglePreferences = { preferred: string; rotated: string[]; marks: Record<string, Point[]> };
export interface DartSpot { at: BullDart; time: number }
const NO_MARKS = {};

function readAngles(key: string, manual: boolean): AnglePreferences {
  const initial = manual ? { preferred: '', rotated: [], marks: {} } : { preferred: '2', rotated: ['2'], marks: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if ((saved?.preferred === '' || angles.includes(saved?.preferred)) && Array.isArray(saved.rotated)) {
      return { preferred: saved.preferred, rotated: angles.filter(id => saved.rotated.includes(id)),
        marks: Object.fromEntries(angles.filter(id => validMarks(saved.marks?.[id])).map(id => [id, saved.marks[id]])) };
    }
  } catch { /* Local storage may be disabled. */ }
  return initial;
}

/** Cameras and layout, set up once per board on the laptop that records. */
interface Setup { player: string; board: string; layout: Layout; corner: Corner; autoStart: boolean; mic: string }
function savedSetup(key: string): Setup | null {
  try {
    const s = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (typeof s?.player !== 'string' || !['', ...angles].includes(s.board) || !(s.layout in layouts) || !/^[TB][LR]$/.test(s.corner)) return null;
    return { player: s.player, board: s.board, layout: s.layout, corner: s.corner, autoStart: s.autoStart === true, mic: typeof s.mic === 'string' ? s.mic : '' };
  } catch { return null; }
}
/** How soon to try the cameras or the microphone again when they are not ready or drop out. */
const RETRY_MS = 15_000;

type Recorder = Awaited<ReturnType<typeof recordReplay>>;

/** Without Windows' "Default" and "Communications" entries, which repeat one of the others. */
const microphones = (list: MediaDeviceInfo[]) => list.filter(d => d.kind === 'audioinput' && d.label && !['default', 'communications'].includes(d.deviceId));

function showOnStage(tournament: string, list: Clip[], { rate, overlay, zoom }: ReplayPrefs, slowUntil?: number) {
  const clips = withCloseUps(list, zoom);
  const channel = replayChannel(tournament);
  channel.postMessage({ tournament, clips, rate, overlay, slowUntil });
  channel.close();
}

/** `automatic`: AutoDarts is scoring, so a dart's time is known. `setup`: only choosing cameras (admin), nothing is recorded as a highlight. `spots`: where AutoDarts saw each dart. */
export function ReplayControls({ open, close, automatic = false, setup = false, spots }: { open: boolean; close: () => void; automatic?: boolean; setup?: boolean; spots?: Map<string, DartSpot> }) {
  const state = useTournamentState()!;
  const { transport } = useTransportContext();
  const { api } = useControl();
  const token = useShareToken();
  const shared = useHighlights();
  const tournament = transport.tournamentId + (state.viewingBoard === 2 ? ':2' : '');
  const angleKey = 'darts-go:replay-angles:' + (state.viewingBoard === 2 ? 2 : 1);
  const [anglesPref, setAnglesPref] = useState(() => readAngles(angleKey, state.viewingBoard === 2));
  const setupKey = 'darts-go:replay-setup:' + (state.viewingBoard === 2 ? 2 : 1);
  const [saved] = useState(() => savedSetup(setupKey));
  const [board, setBoard] = useState(saved?.board ?? anglesPref.preferred);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [player, setPlayer] = useState(saved?.player ?? '');
  const [mic, setMic] = useState(saved?.mic ?? '');
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [hears, setHears] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [layout, setLayout] = useState<Layout>(saved?.layout ?? 'playerMain');
  const [corner, setCorner] = useState<Corner>(saved?.corner ?? 'BR');
  const [autoStart, setAutoStart] = useState(saved?.autoStart ?? false);
  // Stopped by hand: stay stopped until started by hand or reloaded.
  const [stopped, setStopped] = useState(false);
  const [retry, setRetry] = useState(0);
  const [track, setTrack] = useState<MediaStreamTrack>();
  const [finding, setFinding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [clips, setClips] = useState<Clip[]>([]);
  const [folder, setFolder] = useState<ClipFolder | null>(null);
  useEffect(() => { void savedFolder().then(setFolder).catch(() => undefined); }, [open]);
  const [auto, setAuto] = useState(true);
  const [marking, setMarking] = useState<HTMLCanvasElement | null>(null);
  const [reelPreview, setReelPreview] = useState<Playback | null>(null);
  const [exporting, setExporting] = useState(false);
  const [prefs, setPrefs] = useState(savedPrefs);
  // Read when a delayed highlight fires, so a change during the reaction time counts.
  const options = useRef({ auto, prefs, automatic });
  options.current = { auto, prefs, automatic };
  const [rec, setRec] = useState<Recorder | null>(null);
  const active = useRef(true);
  const preview = useRef<HTMLDivElement>(null);
  const current = useRef<Recorder | null>(null);
  const last = lastDartId(state);
  const game = state.ffa ? 'Free-for-all' : state.live?.matchId ?? 'Practice';
  const previous = useRef(last);
  const lastSeen = useRef(0);
  const timers = useRef(new Map<string, number>());

  // Offer the match's highlights when it ends, until the next one starts.
  const finished = state.ffa ? (ffaView(state.ffa).winner !== null ? game : '') : state.live?.phase === 'POST_MATCH' ? state.live.matchId : '';
  const playing = !finished && !!(state.ffa || state.live);
  const [ended, setEnded] = useState('');
  useEffect(() => {
    if (setup) return;
    if (finished) {
      setEnded(finished);
      void clipStore('list', tournament).then(setClips).catch(() => undefined);
    } else if (playing) setEnded('');
  }, [finished, playing, setup, tournament]);
  // shortcut: "Play again" keeps the free-for-all's id, so its games are told apart by time. After a reload mid-game the offer includes earlier games.
  const freshFfa = !!state.ffa && !state.ffa.darts.length;
  const since = useRef(0);
  useEffect(() => { if (freshFfa) since.current = Date.now(); }, [freshFfa]);
  const movie = ended ? matchMovie(clips.filter(c => c.match === ended && c.at >= since.current)) : [];

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(id => window.clearTimeout(id));
      pending.clear();
    };
  }, [rec]);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; current.current?.stop(); };
  }, []);
  useEffect(() => {
    if (!open) return;
    if (rec && preview.current) preview.current.replaceChildren(rec.canvas);
    void clipStore('list', tournament).then(setClips).catch(() => setMessage('Local storage unavailable.'));
  }, [open, rec, tournament]);

  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media) return;
    const refresh = () => {
      setNames({});
      void media.enumerateDevices().then(list => {
        if (!active.current) return;
        setDevices(old => old.length ? list.filter(d => d.kind === 'videoinput') : old);
        setMics(old => old.length ? microphones(list) : old);
      }).catch(() => undefined);
    };
    media.addEventListener('devicechange', refresh);
    return () => media.removeEventListener('devicechange', refresh);
  }, []);

  function updateAngles(next: AnglePreferences) {
    setAnglesPref(next);
    try { localStorage.setItem(angleKey, JSON.stringify(next)); }
    catch { setMessage('Camera preferences only apply to this session. Browser storage unavailable.'); }
  }

  // Close-ups cost a little video encoding, so only record them when they can be used.
  useEffect(() => {
    rec?.setAngles(anglesPref.rotated, automatic && prefs.zoom ? anglesPref.marks : NO_MARKS);
  }, [rec, anglesPref, automatic, prefs.zoom]);
  useEffect(() => setMarking(null), [rec, board, open]);

  function updatePrefs(change: Partial<ReplayPrefs>) {
    const next = { ...prefs, ...change };
    setPrefs(next);
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); }
    catch { setMessage('Replay settings only apply to this session. Browser storage unavailable.'); }
  }

  function compose(next: Layout, position: Corner) {
    setLayout(next);
    setCorner(position);
    current.current?.compose(next, position);
  }

  async function selectSources(nextPlayer: string, nextBoard: string) {
    if (!rec) {
      setPlayer(nextPlayer);
      setBoard(nextBoard);
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await rec.switchSources(nextPlayer, nextBoard);
    } catch (e) {
      setMessage('Camera unchanged. ' + (e as Error).message);
    } finally { setBusy(false); }
  }

  // Remember the cameras to start by themselves only once they have worked.
  useEffect(() => {
    if (!rec && autoStart) return;
    try { localStorage.setItem(setupKey, JSON.stringify({ player, board, layout, corner, autoStart, mic } satisfies Setup)); }
    catch { setMessage('Camera setup only applies to this session. Browser storage unavailable.'); }
  }, [rec, player, board, layout, corner, autoStart, mic]);

  // The microphone comes and goes by itself: clips are saved without sound meanwhile.
  useEffect(() => {
    if (!rec) return;
    let done = false;
    let failed = false;
    let timer: number | undefined;
    const lost = (e: Error) => {
      if (done) return;
      setHears(false);
      if (!failed) setMessage('Clips have no sound. ' + e.message);
      failed = true;
      timer = window.setTimeout(listen, RETRY_MS);
    };
    const listen = () => void rec.listen(mic, lost).then(() => {
      if (done) return;
      setHears(!!mic);
      if (failed) setMessage('The microphone is back.');
      failed = false;
    }, lost);
    listen();
    return () => { done = true; window.clearTimeout(timer); setHears(false); };
  }, [rec, mic]);

  // Get recording by itself, and again after a camera drops out or AutoDarts starts late.
  useEffect(() => {
    if (!autoStart || stopped || rec || busy || (!board && !player)) return;
    const timer = window.setTimeout(() => void start().finally(() => setRetry(n => n + 1)), retry ? RETRY_MS : 0);
    return () => window.clearTimeout(timer);
  }, [autoStart, stopped, rec, busy, retry, player, board]);

  async function cameras() {
    setFinding(true);
    try {
      if (!navigator.mediaDevices) throw Error('Open the scorer on localhost or HTTPS.');
      let inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      if (!inputs.some(d => d.label)) {
        const permission = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        permission.getTracks().forEach(t => t.stop());
        inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      }
      setDevices(inputs);
      if (!current.current && !inputs.some(d => d.deviceId === player)) {
        setPlayer(inputs.find(d => /eternico/i.test(d.label))?.deviceId ?? '');
      }
      setMessage('');
    } catch (e) { setMessage('Camera access failed. ' + (e as Error).message); }
    finally { setFinding(false); }
  }
  async function findMics() {
    setFinding(true);
    try {
      if (!navigator.mediaDevices) throw Error('Open the scorer on localhost or HTTPS.');
      const permission = await navigator.mediaDevices.getUserMedia({ audio: true });
      permission.getTracks().forEach(t => t.stop());
      setMics(microphones(await navigator.mediaDevices.enumerateDevices()));
      setMessage('');
    } catch (e) { setMessage('Microphone access failed. ' + (e as Error).message); }
    finally { setFinding(false); }
  }
  async function start() {
    setBusy(true);
    setMessage('');
    setStopped(false);
    try {
      const recorder = await recordReplay(player, board, error => {
        setMessage(error);
        current.current = null;
        setRec(null);
        setTrack(undefined);
      }, (sources, warning) => {
        if (!active.current) return;
        setPlayer(sources.player);
        setBoard(sources.board);
        setTrack(sources.track);
        setMessage(warning ?? '');
      });
      if (!active.current) { recorder.stop(); return; }
      recorder.compose(layout, corner);
      current.current = recorder;
      setRec(recorder);
    } catch (e) { setMessage('Recording unavailable. ' + ((e as Error).message || 'The player camera was not found. Check it is connected, or choose another.')); }
    finally { setBusy(false); }
  }
  /** `file: false`: a longer version follows, so do not copy this one to the clip folder. */
  async function save(title: string, match: string, { play = false, keep = true, dart = false, file = true, seconds = CLIP_SECONDS, ...extra }: { play?: boolean; keep?: boolean; dart?: boolean; file?: boolean; seconds?: number } & Partial<Pick<Clip, 'id' | 'at' | 'info' | 'moment' | 'closeUp'>>) {
    if (!current.current) return;
    try {
      const { prefs } = options.current;
      if (dart) {
        // The dart close up and then the reaction, or without a close-up the dart and reaction in one.
        const close = !!extra.closeUp;
        const clip: Clip = { id: crypto.randomUUID(), video: current.current.show(close ? REACTION_SECONDS : DART_SECONDS + REACTION_SECONDS), title, match, tournament, at: Date.now(), ...extra };
        showOnStage(tournament, [...closeUpOf(clip), { ...clip, closeUp: undefined }], prefs, close ? undefined : REACTION_SECONDS);
        return;
      }
      const clip: Clip = { id: crypto.randomUUID(), ...current.current.keep(seconds), title, match, tournament, at: Date.now(), ...extra };
      // Stage gets a short version without sound.
      if (play) showOnStage(tournament, [{ ...clip, video: current.current.show(prefs.seconds), sound: false }], prefs);
      if (!keep) return;
      setClips(await clipStore('save', tournament, clip));
      setMessage('Saved · ' + title);
      if (file) await toFolder();
    } catch (e) { setMessage('Save failed. ' + (e as Error).message); }
  }

  useEffect(() => {
    const old = previous.current;
    previous.current = last;
    if (old !== last) lastSeen.current = performance.now();
    if (setup || !rec || !last || old === last || (old && !dartStands(state, old))) return;
    const moment = replayMoment(state);
    if (!moment || (!moment.kind && !moment.treble && moment.scored < Math.min(...VISITS))) return;
    const { kind, title, info, key, scored, treble } = moment;
    // Keep a few seconds of reaction, and cancel a corrected winning dart.
    window.clearTimeout(timers.current.get(last));
    const seen = performance.now();
    const timer = window.setTimeout(() => {
      timers.current.delete(last);
      const { auto, prefs, automatic } = options.current;
      const play = instantReplay(moment, prefs, automatic);
      const main = kind === 'max' || kind === 'checkout';
      // One clip per visit: a 140 that ends on T20 is a 140, not a treble.
      const big = scored >= (prefs.visits || 100);
      const keep = auto && (main || (prefs.visits > 0 && big) || (prefs.trebles && treble));
      if ((play || keep) && current.current === rec && dartStands(transport.getSnapshot()?.state, last)) {
        const spot = spotOf(last, seen);
        const closeUp = spot && rec.closeUp(spot.at, spot.time);
        const extra = { info, moment: key, closeUp };
        const visit = play === 'visit';
        if (play === 'dart') void save(title, game, { dart: true, ...extra });
        if (keep || visit) {
          const name = !main && (big || (visit && !keep)) ? info.player + ' · ' + scored : title;
          const clip = { id: crypto.randomUUID(), at: Date.now(), ...extra };
          const cheer = main && keep;
          void save(name, game, { ...clip, play: visit, keep, file: !cheer });
          // Saved right away, so nothing that happens meanwhile can lose it, and then again with more of the reaction.
          if (cheer) window.setTimeout(() => {
            if (current.current === rec && dartStands(transport.getSnapshot()?.state, last)) void save(name, game, { ...clip, seconds: CLIP_SECONDS + CHEER_SECONDS - REACTION_SECONDS });
            else void toFolder();
          }, (CHEER_SECONDS - REACTION_SECONDS) * 1000);
        }
      }
    }, REACTION_SECONDS * 1000);
    timers.current.set(last, timer);
  }, [last, rec, transport]);

  /** Where AutoDarts saw a dart. A free-for-all dart typed after an undo can have the id of the one before it, so the times must match. */
  function spotOf(id: string | undefined, seen: number) {
    const spot = id ? spots?.get(id) : undefined;
    return spot && Math.abs(seen - spot.time) < 3000 ? spot : undefined;
  }
  function manual(title: string, play = false) {
    const spot = play ? spotOf(last, lastSeen.current) : undefined;
    // Only a dart that is in the replayed seconds.
    const closeUp = spot && performance.now() - spot.time < prefs.seconds * 1000 ? rec?.closeUp(spot.at, spot.time) : undefined;
    void save(title, game, { play, info: replayMoment(state)?.info, closeUp });
  }
  const reel = reelClips(clips);
  /** Copy new clips to the folder. The clips in the app are safe whatever happens here. */
  async function toFolder() {
    try {
      // Read again: it may have been chosen in another tab, or access taken back.
      const now = await savedFolder();
      setFolder(now);
      const latest = transport.getSnapshot()?.state;
      if (now?.ready && latest) await fileClips(tournament, latest, options.current.prefs);
    } catch (e) { setMessage('Clip saved in the app, but not in the folder. ' + (e as Error).message); }
  }
  async function pickFolder(get: () => Promise<ClipFolder | null>) {
    try {
      const now = await get();
      setFolder(now);
      if (now && !now.ready) setMessage('The browser did not allow writing to ' + now.name + '.');
      if (!now?.ready) return;
      setMessage('Clips are copied to ' + now.name);
      await toFolder();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage('Folder not available. ' + (e as Error).message);
    }
  }
  async function exportFile(list: Clip[], name: string, matchId?: string) {
    setExporting(true);
    try { setMessage('Video saved · ' + await saveReel(list, state, prefs, name, matchId)); }
    catch (e) { if ((e as Error).name !== 'AbortError') setMessage('Export failed. ' + (e as Error).message); }
    finally { setExporting(false); }
  }

  async function shareClip(clip: Clip) {
    try {
      const video = await phoneVideo(clip, prefs.zoom);
      await api.highlights!.share(token ?? '', transport.tournamentId, { path: clip.id + '.mp4', title: clip.title, at: clip.at, info: clip.info ?? null }, video);
      setMessage('Guests can watch it now · ' + clip.title);
      await shared.changed();
    } catch (e) { setMessage('Sharing failed. ' + describeControlError(e)); }
  }

  const saveButton = <Button size="sm" variant="gold" onClick={() => manual('Highlight')}>Save last 20s</Button>;
  return <>
    {rec && <><span className="text-accent-danger">● REC{hears ? ' with sound' : mic && ', no sound'}</span>{saveButton}
      <Button size="sm" onClick={() => manual('Instant replay', true)}>Replay now</Button></>}
    {message && !open && <span role="status">{message}</span>}
    {!setup && !open && folder && !folder.ready && <Button size="sm" variant="gold" onClick={() => void pickFolder(() => savedFolder(true))}>Allow clip folder</Button>}
    {!!movie.length && !open && <section aria-label="Match highlights" className="flex basis-full flex-wrap items-center gap-2 rounded-lg bg-bg-elevated p-2">
      <strong className="font-display text-sm text-accent-gold uppercase">Match highlights · {movie.length} {movie.length === 1 ? 'clip' : 'clips'}</strong>
      <Button size="sm" variant="gold" onClick={() => setReelPreview({ clips: withCloseUps(movie, prefs.zoom), rate: prefs.rate, overlay: prefs.overlay })}>Watch</Button>
      <Button size="sm" onClick={() => showOnStage(tournament, movie, prefs)}>Play on Stage</Button>
      <Button size="sm" busy={exporting} onClick={() => void exportFile(movie, 'Match highlights', ended)}>Save as one video</Button>
      <Button size="sm" variant="ghost" onClick={() => setEnded('')}>Not now</Button>
    </section>}
    {open && <Modal title="Local replays" wide onClose={close}>
      <div className="space-y-4">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="block font-bold">AutoDarts angle
              <select className="mt-1 block w-full rounded-md bg-bg-elevated p-2" value={board} disabled={busy || finding}
                onChange={e => void selectSources(player, e.target.value)}>
                <option disabled={!!rec && !player} value="">Off</option>
                {angles.map(id => <option key={id} value={id}>
                  {names[id]?.trim() ? names[id].trim() + ' · Camera ' + (Number(id) + 1) : 'Camera ' + (Number(id) + 1)}
                  {id === anglesPref.preferred ? ' · Default' : ''}
                </option>)}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {board && <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={anglesPref.rotated.includes(board)} disabled={busy}
                  onChange={e => updateAngles({ ...anglesPref, rotated: e.target.checked
                    ? [...anglesPref.rotated, board] : anglesPref.rotated.filter(id => id !== board) })} />
                Rotate board 180°
              </label>}
              {board && rec && <Button size="sm" disabled={busy} onClick={() => setMarking(rec.still())}>
                {anglesPref.marks[board] ? 'Check dart zoom' : 'Set up dart zoom'}
              </Button>}
              {board !== anglesPref.preferred &&
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => updateAngles({ ...anglesPref, preferred: board })}>
                  {board ? 'Make default' : 'Default to Off'}
                </Button>}
            </div>
            {board && <p className="text-xs text-text-muted">Default and rotation follow camera numbers on this browser. Check the preview after reconnecting.</p>}
            {board && <details>
              <summary className="cursor-pointer text-xs font-bold">Name this angle</summary>
              <input aria-label="Angle name" maxLength={24} className="mt-2 w-full rounded-md border border-border-strong bg-bg-surface p-2"
                placeholder="e.g. A20" value={names[board] ?? ''} onChange={e => setNames({ ...names, [board]: e.target.value })} />
              <p className="text-xs text-text-muted">Check the picture first. Names reset on reload or device changes.</p>
            </details>}
            {!!devices.length && <label className="block font-bold">Player camera
              <select className="mt-1 block w-full rounded-md bg-bg-elevated p-2" value={player} disabled={busy || finding}
                onChange={e => void selectSources(e.target.value, board)}>
                <option disabled={!!rec && !board} value="">Off</option>
                {devices.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || 'Camera ' + (i + 1)}</option>)}
              </select>
            </label>}
            <Button size="sm" disabled={busy} busy={finding} onClick={() => void cameras()}>
              {devices.length ? 'Refresh cameras' : 'Find player cameras'}
            </Button>
            {rec && track && <PlayerFocus key={track.id} track={track} />}
            {!!mics.length && <label className="block font-bold">Microphone
              <select className="mt-1 block w-full rounded-md bg-bg-elevated p-2" value={mic} onChange={e => setMic(e.target.value)}>
                <option value="">Off</option>
                {mic && !mics.some(d => d.deviceId === mic) && <option value={mic}>Not connected</option>}
                {mics.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
              </select>
            </label>}
            <Button size="sm" busy={finding} onClick={() => void findMics()}>{mics.length ? 'Refresh microphones' : mic ? 'Change microphone' : 'Find microphones'}</Button>
            {rec && hears && <MicLevel level={rec.level} />}
            <p className="text-xs text-text-muted">Adds sound to saved clips. Stage replays and clips shared with guests stay silent. Tell people that you record sound.</p>
          </div>
          {rec ? <div className="space-y-2">
            <div ref={preview} className="overflow-hidden rounded-lg bg-black [&_canvas]:w-full" />
            <div className="flex flex-wrap gap-2">{saveButton}
              <Button size="sm" onClick={() => { setStopped(true); rec.stop(); current.current = null; setTrack(undefined); setRec(null); }}>Stop buffer</Button>
            </div>
          </div> : <div className="space-y-3 rounded-lg bg-bg-elevated p-3">
            <p>Start AutoDarts detection for a board angle. For the player, choose a separate webcam such as the Eternico.</p>
            <Button variant="primary" busy={busy} disabled={finding || (!board && !player)} onClick={() => void start()}>Start buffer</Button>
          </div>}
        </div>
        {marking && <ZoomSetup still={marking} rotated={anglesPref.rotated.includes(board)} marks={anglesPref.marks[board]} close={() => setMarking(null)} save={points => {
          const { [board]: _, ...others } = anglesPref.marks;
          updateAngles({ ...anglesPref, marks: points ? { ...others, [board]: points } : others });
          setMarking(null);
        }} />}
        {busy && <p role="status">Connecting to camera…</p>}
        {message && <p role="status" className="font-semibold">{message}</p>}
        {board && player && <Composition layout={layout} corner={corner} change={compose} />}
        <p className="text-xs text-text-muted">Changes apply to new frames. Single-view layouts keep both feeds open for quick cuts. Choose Off to release a feed. Clips stay on this laptop until you share one with guests.</p>
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={autoStart} onChange={e => setAutoStart(e.target.checked)} />Start these cameras by themselves whenever the scorer opens on this laptop</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} />Save 180s and checkouts with {CHEER_SECONDS} seconds of reaction</label>
        <label className="flex flex-wrap items-center gap-2 pl-6">Also save visits of
          <select className="rounded-md bg-bg-elevated p-2" disabled={!auto} value={prefs.visits} onChange={e => updatePrefs({ visits: Number(e.target.value) })}>
            <option value={0}>Off</option>
            {VISITS.map(n => <option key={n} value={n}>{n} or more</option>)}
          </select>
          <span className="text-xs text-text-muted">Pick a lower score for beginners. Each clip takes about 8 to 10 MB on this laptop.</span>
        </label>
        <label className="flex items-center gap-2 pl-6"><input type="checkbox" disabled={!auto} checked={prefs.trebles} onChange={e => updatePrefs({ trebles: e.target.checked })} />Also save last-dart trebles (T17 to T20)</label>
        <p className="text-xs text-text-muted">When a match ends, the scorer offers its highlights as one video: checkouts first, then the highest visits, up to {MOVIE_CLIPS} clips in the order they were thrown.</p>
        <section className="space-y-2 rounded-lg border border-border-subtle p-3">
          <h3 className="font-display uppercase">Clip folder{folder && ' · ' + folder.name}</h3>
          {canUseFolder() ? <div className="flex flex-wrap gap-2">
            {folder && !folder.ready && <Button size="sm" variant="gold" onClick={() => void pickFolder(() => savedFolder(true))}>Allow clip folder</Button>}
            <Button size="sm" onClick={() => void pickFolder(chooseFolder)}>{folder ? 'Choose another folder' : 'Choose folder'}</Button>
            {folder && <Button size="sm" variant="ghost" onClick={() => void forgetFolder().then(() => setFolder(null)).catch(() => setMessage('Local storage unavailable.'))}>Stop using it</Button>}
          </div> : <p>Needs Chrome or Edge on this laptop. In Brave, open <span className="select-all break-all font-mono text-sm">brave://flags/#file-system-access-api</span>, choose Enabled, then Relaunch.</p>}
          <p className="text-xs text-text-muted">{folder
            ? folder.ready ? 'Every saved clip is also copied here, in a folder per event and match. Deleting a clip in the app leaves the file.' : 'The browser wants your permission again. Clips saved until then are copied when you allow it.'
            : 'Choose a folder once, such as a new folder Darts in Videos, and every saved clip is also copied there as a file.'}</p>
        </section>
        <fieldset className="space-y-2 rounded-lg border border-border-subtle p-3">
          <legend className="px-1 font-display uppercase">Instant replays on Stage</legend>
          <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={prefs.instant}
            onChange={e => updatePrefs({ instant: e.target.checked })} />Play automatically after</label>
          <div className="flex flex-wrap gap-4 pl-6">
            {(Object.keys(MOMENTS) as MomentKind[]).map(kind => <label key={kind} className="flex items-center gap-2">
              <input type="checkbox" disabled={!prefs.instant} checked={!prefs.off.includes(kind)} onChange={e => updatePrefs({
                off: e.target.checked ? prefs.off.filter(k => k !== kind) : [...prefs.off, kind] })} />{MOMENTS[kind]}
            </label>)}
            <label className="flex items-center gap-2">Visits of
              <select className="rounded-md bg-bg-elevated p-2" disabled={!prefs.instant} value={prefs.playVisits} onChange={e => updatePrefs({ playVisits: Number(e.target.value) })}>
                <option value={0}>Off</option>
                {VISITS.map(n => <option key={n} value={n}>{n} or more</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!prefs.instant} checked={prefs.monster}
              onChange={e => updatePrefs({ monster: e.target.checked })} />Also in the monster game</label>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 font-semibold">Length
              <select className="rounded-md bg-bg-elevated p-2" value={prefs.seconds} onChange={e => updatePrefs({ seconds: Number(e.target.value) })}>
                {LENGTHS.map(n => <option key={n} value={n}>{n} seconds</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 font-semibold">Playback speed
              <select className="rounded-md bg-bg-elevated p-2" value={prefs.rate} onChange={e => updatePrefs({ rate: Number(e.target.value) })}>
                {RATES.map(r => <option key={r} value={r}>{r}×</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={prefs.overlay}
              onChange={e => updatePrefs({ overlay: e.target.checked })} />Show player and score</label>
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={prefs.zoom}
              onChange={e => updatePrefs({ zoom: e.target.checked })} />Zoom in on the last dart</label>
          </div>
          <p className="text-xs text-text-muted">
            Automatic replays start {REACTION_SECONDS} seconds after the dart is scored and show about {prefs.seconds - REACTION_SECONDS} seconds before it plus the reaction.
            They cover Stage for about {Math.round(prefs.seconds / prefs.rate)} seconds. Click Stage or press Escape there to end one.
            A last-dart treble is a quick one: the dart in slow motion, then the reaction. It needs AutoDarts on Auto and steps aside for a meme.
            The zoom needs AutoDarts on Auto and Set up dart zoom once for the board angle.
            Length and zoom also apply to Replay now. Speed also applies to saved clips. Downloads stay full length at normal speed.
          </p>
        </fieldset>
        <section className="space-y-2 rounded-lg border border-border-subtle p-3">
          <h3 className="font-display uppercase">Highlight reel · {reel.length}</h3>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!reel.length} onClick={() => setReelPreview({ clips: withCloseUps(reel, prefs.zoom), rate: prefs.rate, overlay: prefs.overlay })}>Preview reel</Button>
            <Button size="sm" disabled={!reel.length} onClick={() => showOnStage(tournament, reel, prefs)}>Play reel on Stage</Button>
            <Button size="sm" variant="ghost" onClick={() => showOnStage(tournament, [], prefs)}>Stop Stage playback</Button>
            <Button size="sm" disabled={!reel.length} busy={exporting} onClick={() => void exportFile(reel, state.meta?.kind ? 'Match highlights' : 'Tournament highlights')}>Export as one file</Button>
          </div>
          <label className="flex flex-wrap items-center gap-2 font-semibold">Save files as
            <select className="rounded-md bg-bg-elevated p-2" value={prefs.mp4 ? 'mp4' : 'webm'} onChange={e => updatePrefs({ mp4: e.target.value === 'mp4' })}>
              <option value="mp4">MP4 (plays everywhere)</option>
              <option value="webm">WebM (saves faster)</option>
            </select>
            <span className="text-xs font-normal text-text-muted">For single downloads, joined videos and the clip folder.</span>
          </label>
          <p className="text-xs text-text-muted">180s, checkouts and big visits from this tournament, oldest first. Tick In reel to add any other clip, such as a treble, or to remove one. The file has the close-ups, but not the player and score bar.</p>
        </section>
        <SharedClips shared={shared} />
        <h3 className="font-display uppercase">Tournament clips · {clips.length}</h3>
        <DeleteTrebles clips={clips} done={() => clipStore('list', tournament).then(setClips)} />
        <div className="grid gap-3 sm:grid-cols-2">{clips.map(clip => <ClipRow key={clip.id} clip={clip} prefs={prefs} inReel={reel.includes(clip)} onStage={() => showOnStage(clip.tournament, [clip], prefs)} share={api.highlights && (() => shareClip(clip))} shared={!!shared.clips?.some(c => c.path === clip.id + '.mp4')} include={on =>
          void clipStore('save', tournament, { ...clip, reel: on }).then(setClips).catch(() => setMessage('Save failed.'))} remove={() => {
          if (window.confirm('Delete this clip from the app? A file in your clip folder and a copy shared with guests stay.')) void clipStore('remove', tournament, clip).then(setClips).catch(() => setMessage('Delete failed.'));
        }} />)}</div>
      </div>
    </Modal>}
    {reelPreview && <ReplayScreen playback={reelPreview} change={setReelPreview} sound />}
  </>;
}
