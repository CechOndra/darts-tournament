import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../../components/ui.tsx';
import { computeMatchView } from '../../engine/match.ts';
import { useTournamentState, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { Composition, PlayerFocus } from './ReplaySettings.tsx';
import type { Layout, Corner } from '../../services/replayLayout.ts';
import { clipStore, recordReplay, replayChannel, type Clip } from '../../services/replay.ts';

const angles = ['0', '1', '2'];
type AnglePreferences = { preferred: string; rotated: string[] };

function readAngles(key: string, manual: boolean): AnglePreferences {
  const initial = manual ? { preferred: '', rotated: [] } : { preferred: '2', rotated: ['2'] };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if ((saved?.preferred === '' || angles.includes(saved?.preferred)) && Array.isArray(saved.rotated)) {
      return { preferred: saved.preferred, rotated: angles.filter(id => saved.rotated.includes(id)) };
    }
  } catch { /* Local storage may be disabled. */ }
  return initial;
}

type Recorder = Awaited<ReturnType<typeof recordReplay>>;

function showReplay(clip: Clip) {
  const channel = replayChannel(clip.tournament);
  channel.postMessage(clip);
  channel.close();
}

function ClipRow({ clip, remove }: { clip: Clip; remove: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const src = URL.createObjectURL(clip.video);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [clip.video]);
  return <article className="space-y-2 rounded-lg bg-bg-elevated p-3">
    <strong>{clip.title}</strong>
    <p className="text-xs text-text-muted">{new Date(clip.at).toLocaleString()} · {clip.match}</p>
    {url && <video src={url} className="w-full" controls muted playsInline preload="none" />}
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm" onClick={() => showReplay(clip)}>Play on Stage</Button>
      <a href={url} download={'darts-' + clip.at + '.webm'} className="text-accent-gold">Download</a>
      <Button size="sm" variant="ghost" onClick={remove}>Delete</Button>
    </div>
  </article>;
}

export function ReplayControls({ open, close }: { open: boolean; close: () => void }) {
  const state = useTournamentState()!;
  const { transport } = useTransportContext();
  const tournament = transport.tournamentId + (state.viewingBoard === 2 ? ':2' : '');
  const angleKey = 'darts-go:replay-angles:' + (state.viewingBoard === 2 ? 2 : 1);
  const [anglesPref, setAnglesPref] = useState(() => readAngles(angleKey, state.viewingBoard === 2));
  const [board, setBoard] = useState(anglesPref.preferred);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [player, setPlayer] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  const [layout, setLayout] = useState<Layout>('playerMain');
  const [corner, setCorner] = useState<Corner>('BR');
  const [track, setTrack] = useState<MediaStreamTrack>();
  const [finding, setFinding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [clips, setClips] = useState<Clip[]>([]);
  const [auto, setAuto] = useState(true);
  const [rec, setRec] = useState<Recorder | null>(null);
  const active = useRef(true);
  const preview = useRef<HTMLDivElement>(null);
  const current = useRef<Recorder | null>(null);
  const last = state.throws.findLast(d => d.matchId === state.live?.matchId);
  const previous = useRef(last?.id);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(id => window.clearTimeout(id));
      pending.clear();
    };
  }, [auto, rec]);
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
        if (active.current) setDevices(old => old.length ? list.filter(d => d.kind === 'videoinput') : old);
      }).catch(() => undefined);
    };
    media.addEventListener('devicechange', refresh);
    return () => media.removeEventListener('devicechange', refresh);
  }, []);

  function updateAngles(next: AnglePreferences) {
    setAnglesPref(next);
    current.current?.setRotatedAngles(next.rotated);
    try { localStorage.setItem(angleKey, JSON.stringify(next)); }
    catch { setMessage('Camera preferences only apply to this session. Browser storage unavailable.'); }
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
  async function start() {
    setBusy(true);
    setMessage('');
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
      recorder.setRotatedAngles(anglesPref.rotated);
      recorder.compose(layout, corner);
      current.current = recorder;
      setRec(recorder);
    } catch (e) { setMessage('Recording unavailable. ' + (e as Error).message); }
    finally { setBusy(false); }
  }
  async function save(title: string, match: string, play = false) {
    if (!current.current) return;
    try {
      const clip = { id: crypto.randomUUID(), video: current.current.save(), title, match, tournament, at: Date.now() };
      if (play) showReplay(clip);
      setClips(await clipStore('save', tournament, clip));
      setMessage('Saved · ' + title);
    } catch (e) { setMessage('Save failed. ' + (e as Error).message); }
  }

  useEffect(() => {
    const old = previous.current;
    previous.current = last?.id;
    if (!auto || !rec || !last || old === last.id || (old && !state.throws.some(d => d.id === old))) return;
    const visit = last.dartIndex === 3 && state.live?.matchId === last.matchId
      ? computeMatchView(state)?.legs[last.legIndex]?.visits.find(v => v.visitIndex === last.visitIndex)
      : undefined;
    const maximum = visit?.complete && !visit.bust && visit.scored === 180;
    if (!last.isCheckoutDart && !maximum) return;
    const title = (state.players[last.playerId]?.name ?? 'Player') + (last.isCheckoutDart ? ' · Checkout' : ' · 180');
    // Keep a few seconds of reaction, and cancel a corrected winning dart.
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      if (current.current === rec && transport.getSnapshot()?.state.throws.some(d => d.id === last.id)) void save(title, last.matchId);
    }, 3500);
    timers.current.add(timer);
  }, [last?.id, rec, auto, transport]);

  const saveButton = <Button size="sm" variant="gold" onClick={() => void save('Highlight', state.live?.matchId ?? 'Practice')}>Save last 20s</Button>;
  return <>
    {rec && <><span className="text-accent-danger">● REC</span>{saveButton}
      <Button size="sm" onClick={() => void save('Instant replay', state.live?.matchId ?? 'Practice', true)}>Replay now</Button></>}
    {message && !open && <span role="status">{message}</span>}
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
          </div>
          {rec ? <div className="space-y-2">
            <div ref={preview} className="overflow-hidden rounded-lg bg-black [&_canvas]:w-full" />
            <div className="flex flex-wrap gap-2">{saveButton}
              <Button size="sm" onClick={() => { rec.stop(); current.current = null; setTrack(undefined); setRec(null); }}>Stop buffer</Button>
            </div>
          </div> : <div className="space-y-3 rounded-lg bg-bg-elevated p-3">
            <p>Start AutoDarts detection for a board angle. For the player, choose a separate webcam such as the Eternico.</p>
            <Button variant="primary" busy={busy} disabled={finding || (!board && !player)} onClick={() => void start()}>Start buffer</Button>
          </div>}
        </div>
        {busy && <p role="status">Connecting to camera…</p>}
        {message && <p role="status" className="font-semibold">{message}</p>}
        {board && player && <Composition layout={layout} corner={corner} change={compose} />}
        <p className="text-xs text-text-muted">Changes apply to new frames. Single-view layouts keep both feeds open for quick cuts. Choose Off to release a feed. Clips stay in this browser.</p>
        <label className="flex items-center gap-2"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} />Save 180s and checkouts with 3.5 seconds of reaction</label>
        <h3 className="font-display uppercase">Tournament clips · {clips.length}</h3>
        <div className="grid gap-3 sm:grid-cols-2">{clips.map(clip => <ClipRow key={clip.id} clip={clip} remove={() => {
          if (window.confirm('Delete this local clip?')) void clipStore('remove', tournament, clip).then(setClips).catch(() => setMessage('Delete failed.'));
        }} />)}</div>
      </div>
    </Modal>}
  </>;
}
