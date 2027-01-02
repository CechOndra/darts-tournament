import type { FxKind } from '../../engine/ffaFx.ts';
import type { TennisResult } from '../../engine/ffaGames.ts';
import type { DartSoundKind } from '../../engine/types.ts';
import { overrideUrl } from './overrides.ts';
import { audio, isAudioUnlocked, isMuted, playCrowdSound } from './sound.ts';

/** Dart sounds are kept quiet so they never drown the caller or a meme. */
const VOLUME = 0.5;

function ping(freq: number, start: number, duration: number, type: OscillatorType, gain: number): void {
  const c = audio()!;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * VOLUME, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Filtered noise that sweeps from high to low while moving across the stereo field: a near miss past the ear. */
function swoosh(): void {
  const c = audio()!;
  const len = 0.45;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 2.5;
  filter.frequency.setValueAtTime(4200, c.currentTime);
  filter.frequency.exponentialRampToValueAtTime(700, c.currentTime + len);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.55 * VOLUME, c.currentTime + len * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + len);
  const pan = c.createStereoPanner();
  pan.pan.setValueAtTime(-0.9, c.currentTime);
  pan.pan.linearRampToValueAtTime(0.9, c.currentTime + len);
  src.connect(filter).connect(g).connect(pan).connect(c.destination);
  src.start();
}

const SYNTH: Record<DartSoundKind, () => void> = {
  HOT: () => {
    ping(1047, 0, 0.35, 'triangle', 0.25);
    ping(1568, 0.09, 0.45, 'triangle', 0.25);
  },
  TREBLE: () => {
    ping(880, 0, 0.4, 'triangle', 0.25);
    ping(1760, 0, 0.2, 'sine', 0.08);
  },
  DOUBLE: () => {
    ping(330, 0, 0.12, 'sine', 0.4);
    ping(660, 0, 0.06, 'triangle', 0.15);
  },
  BULL: () => {
    ping(110, 0, 0.3, 'sine', 0.5);
    ping(1320, 0.05, 0.4, 'triangle', 0.18);
  },
  MISS: swoosh,
  HIGH: () => {
    ping(180, 0, 0.1, 'sine', 0.45);
    ping(90, 0, 0.14, 'triangle', 0.3);
  },
};

/** Project files public/darts/<kind>.mp3 (hot, treble, double, bull, miss), found once at start; every device gets them. */
const fileUrl = new Map<string, string>();
if (typeof fetch !== 'undefined') {
  for (const k of ['HOT', 'TREBLE', 'DOUBLE', 'BULL', 'MISS', 'HIGH']) {
    const url = `${import.meta.env.BASE_URL}darts/${k.toLowerCase()}.mp3`;
    fetch(url, { method: 'HEAD' })
      .then((r) => r.ok && (r.headers.get('content-type') ?? '').startsWith('audio') && fileUrl.set(k, url))
      .catch(() => undefined);
  }
}

/** Tennis: the racket, the net, and the crowd: it cheers an ace and every great shot, and groans when the ball is out. */
const TENNIS_FILE = { HIT: 'hit', FAULT: 'net', NET: 'net', ACE: 'cheer', WINNER: 'cheer', LINE: 'cheer', DROP: 'cheer' };
export function playTennisSound(result: TennisResult): void {
  if (isMuted() || !isAudioUnlocked()) return;
  if (result === 'OUT') return playCrowdSound('OOOH');
  void new Audio(`${import.meta.env.BASE_URL}tennis/${TENNIS_FILE[result]}.mp3`).play().catch(() => undefined);
}

/** Killer and the monster game: one file per kind of moment (public/game/README.md); these two borrow another one's. */
const FX_FILE: Partial<Record<FxKind, string>> = { CURE: 'heal', WON: 'epic' };
export function playFxSound(kind: FxKind): void {
  if (isMuted() || !isAudioUnlocked()) return;
  void new Audio(`${import.meta.env.BASE_URL}game/${FX_FILE[kind] ?? kind.toLowerCase()}.mp3`).play().catch(() => undefined);
}

/** Order: a file uploaded in this browser (slot dart:<kind>), then the project file, then the generated sound. */
export function playDartSound(kind: DartSoundKind): void {
  if (isMuted() || !isAudioUnlocked()) return;
  const custom = overrideUrl(`dart:${kind}`) ?? fileUrl.get(kind);
  if (custom) {
    const a = new Audio(custom);
    a.volume = VOLUME;
    void a.play().catch(() => undefined);
    return;
  }
  SYNTH[kind]();
}
