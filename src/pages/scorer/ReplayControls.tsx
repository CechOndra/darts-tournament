import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../../components/ui.tsx';
import { computeMatchView } from '../../engine/match.ts';
import { useTournamentState, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { clipStore, recordReplay, replayChannel, type Clip } from '../../services/replay.ts';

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
  const [board, setBoard] = useState('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [player, setPlayer] = useState('');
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
      setPlayer(inputs.find(d => /eternico/i.test(d.label))?.deviceId ?? '');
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
      });
      if (!active.current) { recorder.stop(); return; }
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
        <p>Silent video stays in this browser. Download clips to keep a copy. Open Stage in the same browser and site on this laptop for projector playback.</p>
        {!rec ? <>
          <div className="flex flex-wrap items-center gap-3">
            <label>AutoDarts angle <select className="rounded bg-bg-elevated p-2" value={board} onChange={e => setBoard(e.target.value)}>
              <option value="">Off</option>
              {['0', '1', '2'].map(id => <option key={id} value={id}>Camera {Number(id) + 1}</option>)}
            </select></label>
            <Button size="sm" busy={finding} onClick={() => void cameras()}>Find player cameras</Button>
            {!!devices.length && <label>Player <select className="rounded bg-bg-elevated p-2" value={player} onChange={e => setPlayer(e.target.value)}>
              <option value="">Off</option>
              {devices.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || 'Camera ' + (i + 1)}</option>)}
            </select></label>}
          </div>
          <p className="text-text-muted">Start detection for a board angle. For the player, pick a separate webcam. Leave the three USB scoring cameras with AutoDarts.</p>
          <Button variant="primary" busy={busy} disabled={finding || (!board && !player)} onClick={() => void start()}>Start buffer</Button>
        </> : <>
          <div ref={preview} className="mx-auto max-w-md overflow-hidden rounded-lg [&_canvas]:w-full" />
          <div className="flex gap-2">{saveButton}<Button size="sm" onClick={() => { rec.stop(); current.current = null; setRec(null); }}>Stop buffer</Button></div>
        </>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} />Save 180s and checkouts with 3.5 seconds of reaction</label>
        <p role="status" className="text-accent-gold">{message}</p>
        <h3 className="font-display uppercase">Tournament clips · {clips.length}</h3>
        <div className="grid gap-3 sm:grid-cols-2">{clips.map(clip => <ClipRow key={clip.id} clip={clip} remove={() => {
          if (window.confirm('Delete this local clip?')) void clipStore('remove', tournament, clip).then(setClips).catch(() => setMessage('Delete failed.'));
        }} />)}</div>
      </div>
    </Modal>}
  </>;
}
