import { overrideUrl } from './audio/overrides.ts';
import { isAudioUnlocked, isMuted } from './audio/sound.ts';

/** Meme files in public/memes/: user images win over the shipped .svg placeholders. */
const IMAGE_EXTS = ['png', 'jpg', 'gif', 'webp', 'svg'];
const soundCache = new Map<string, Promise<string | null>>();

async function exists(url: string, kind: 'image' | 'audio'): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    return r.ok && (r.headers.get('content-type') ?? '').startsWith(kind);
  } catch {
    return false;
  }
}

/** Not cached: a stage tab left open must pick up images added or renamed later (a few HEAD requests per meme). */
export async function memeImage(file: string): Promise<string | null> {
  for (const ext of IMAGE_EXTS) {
    const url = `${import.meta.env.BASE_URL}memes/${file}.${ext}`;
    if (await exists(url, 'image')) return url;
  }
  return null;
}

function memeSound(file: string): Promise<string | null> {
  let p = soundCache.get(file);
  if (!p) {
    const url = `${import.meta.env.BASE_URL}memes/${file}.mp3`;
    p = exists(url, 'audio').then((ok) => (ok ? url : null));
    soundCache.set(file, p);
  }
  return p;
}

const MAX_VARIANTS = 8;
const lastPick = new Map<string, string>();

/**
 * Several versions of one meme: `bust`, `bust-2`, `bust-3`... (image and/or mp3, numbered without gaps).
 * One is chosen at random, never the same one twice in a row, so a meme that fires often stays fresh.
 */
export async function pickVariant(file: string): Promise<string> {
  const names = [file];
  for (let n = 2; n <= MAX_VARIANTS; n++) {
    const name = `${file}-${n}`;
    if (!(await memeImage(name)) && !(await memeSound(name))) break;
    names.push(name);
  }
  const fresh = names.length > 1 ? names.filter((n) => n !== lastPick.get(file)) : names;
  const chosen = fresh[Math.floor(Math.random() * fresh.length)]!;
  lastPick.set(file, chosen);
  return chosen;
}

/** The meme's mp3 if there is one, otherwise (optionally) the caption read aloud. */
export async function playMemeAudio(file: string, caption: string, speech: boolean): Promise<void> {
  if (isMuted() || !isAudioUnlocked()) return;
  const sound = overrideUrl(`meme:${file}`) ?? (await memeSound(file));
  if (sound) {
    void new Audio(sound).play().catch(() => undefined);
    return;
  }
  if (speech && typeof speechSynthesis !== 'undefined') {
    // Queue after the score caller instead of cutting it off.
    speechSynthesis.speak(new SpeechSynthesisUtterance(caption));
  }
}

/** Fetches every shipped meme image and sound once, so the first meme of a game does not wait for the network. */
export async function warmMemes(files: string[]): Promise<void> {
  for (const file of files) {
    for (let n = 1; n <= MAX_VARIANTS; n++) {
      const name = n === 1 ? file : `${file}-${n}`;
      const img = await memeImage(name);
      if (img) new Image().src = img;
      const snd = await memeSound(name);
      if (snd) void fetch(snd).catch(() => undefined);
      if (n > 1 && !img && !snd) break;
    }
  }
}

export const MEME_TEST_EVENT = 'MEME_TEST';

