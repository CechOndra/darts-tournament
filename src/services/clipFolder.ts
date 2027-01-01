import type { TournamentState } from '../engine/state.ts';
import { clipName, eventFolder, matchFolder } from './clipNames.ts';
import { clipStore, exportReel, keptFile, reelFile, reelMp4, type Clip } from './replay.ts';

/** Chrome and Edge only; TypeScript does not know these yet. */
type Folder = FileSystemDirectoryHandle & Record<'queryPermission' | 'requestPermission', (o: { mode: 'readwrite' }) => Promise<PermissionState>>;
type Picker = (o: object) => Promise<Folder>;
const picker = () => (window as { showDirectoryPicker?: Picker }).showDirectoryPicker;
export const canUseFolder = () => !!picker();

/** Remembers the chosen folder, and which folder belongs to which event. */
async function store<T>(key: string, value?: T | null): Promise<T | undefined> {
  const request = indexedDB.open('darts-go-folder', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('kv');
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('kv', value === undefined ? 'readonly' : 'readwrite');
      const kv = tx.objectStore('kv');
      const old = kv.get(key);
      if (value === null) kv.delete(key);
      else if (value !== undefined) kv.put(value, key);
      tx.oncomplete = () => resolve(old.result as T | undefined);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

/** `ready`: the browser lets us write. After a restart it wants to be asked again, from a click. */
export interface ClipFolder { name: string; ready: boolean }
const RW = { mode: 'readwrite' } as const;
export async function savedFolder(ask = false): Promise<ClipFolder | null> {
  const root = await store<Folder>('root');
  if (!root) return null;
  const allowed = ask ? await root.requestPermission(RW) : await root.queryPermission(RW);
  return { name: root.name, ready: allowed === 'granted' };
}
export async function chooseFolder(): Promise<ClipFolder> {
  const root = await picker()!({ id: 'darts-clips', startIn: 'videos', ...RW });
  await store('root', root);
  return { name: root.name, ready: true };
}
export const forgetFolder = () => store('root', null);

const missing = (e: unknown) => (e as Error).name === 'NotFoundError';
/** The name, or with a number added when something is already called that. */
export async function freeName(dir: FileSystemDirectoryHandle, name: string, ending = ''): Promise<string> {
  for (let n = 1; ; n++) {
    const full = name + (n > 1 ? ` (${n})` : '') + ending;
    try { await (ending ? dir.getFileHandle(full) : dir.getDirectoryHandle(full)); }
    catch (e) {
      if (missing(e)) return full;
      // A folder has a file's name, or the other way round: taken too.
      if ((e as Error).name !== 'TypeMismatchError') throw e;
    }
  }
}

/** The folder of one event or match keeps its name once made, even if the event is renamed or runs past midnight. */
async function ownFolder(parent: FileSystemDirectoryHandle, key: string, wanted: string) {
  const name = await store<string>(key) ?? await freeName(parent, wanted);
  const dir = await parent.getDirectoryHandle(name, { create: true });
  await store(key, name);
  return dir;
}

async function folderFor(state: TournamentState, at: number, matchId?: string): Promise<FileSystemDirectoryHandle> {
  const root = await store<Folder>('root');
  if (!root || await root.queryPermission(RW) !== 'granted') throw Error('The clip folder is not available.');
  const id = 'event/' + state.meta?.id;
  const event = await ownFolder(root, id, eventFolder(state, at));
  const inner = matchId && matchFolder(state, matchId);
  return inner ? ownFolder(event, id + '/' + matchId, inner) : event;
}

/** Make a new file. One that fails is taken away again. Returns its name. */
async function write(dir: FileSystemDirectoryHandle, name: string, ending: string, fill: (stream: FileSystemWritableFileStream) => Promise<void>) {
  const full = await freeName(dir, name, ending);
  const file = await dir.getFileHandle(full, { create: true });
  try { await fill(await file.createWritable()); }
  catch (e) {
    await dir.removeEntry(full).catch(() => undefined);
    throw e;
  }
  return dir.name + '/' + full;
}

// One at a time, also between scorer tabs: names are checked before they are used.
const inTurn = <T>(work: () => Promise<T>): Promise<T> => navigator.locks.request('darts-go-files', work) as Promise<T>;

async function put(stream: FileSystemWritableFileStream, video: Blob) {
  try { await stream.write(video); await stream.close(); }
  catch (e) { await stream.abort().catch(() => undefined); throw e; }
}

/** How files are saved: with the close-ups, and as MP4 or as the WebM it was recorded in. */
export interface FileStyle { zoom: boolean; mp4: boolean }

/** Copy every clip of this event that is not in the folder yet. Ones that failed earlier get another try. */
export const fileClips = (tournament: string, state: TournamentState, style: FileStyle) => inTurn(async () => {
  const waiting = (await clipStore('list', tournament)).filter(c => !c.filed).reverse();
  for (const clip of waiting) {
    const dir = await folderFor(state, clip.at, clip.match);
    const { video, ending } = await keptFile(clip, style);
    await write(dir, clipName(clip), ending, stream => put(stream, video));
    await clipStore('filed', tournament, clip);
  }
  return waiting.length;
});

/** Save clips as one video: into the clip folder, where the host picks, or as a normal download. Returns what to tell the host. */
export async function saveReel(clips: Clip[], state: TournamentState, { zoom, mp4 }: FileStyle, name: string, matchId?: string): Promise<string> {
  const ending = mp4 ? '.mp4' : '.webm';
  // shortcut: an MP4 or a download is in memory as a whole first, stream it if reels of an hour or more are wanted.
  const make = () => (mp4 ? reelMp4 : reelFile)(clips, zoom);
  const fill = async (stream: FileSystemWritableFileStream) => mp4 ? put(stream, await make()) : exportReel(clips, stream, zoom);
  if ((await savedFolder())?.ready) return inTurn(async () => write(await folderFor(state, clips[0]!.at, matchId), name, ending, fill));
  const pick = (window as { showSaveFilePicker?: (options: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
  const full = eventFolder(state, clips[0]!.at) + ' - ' + name + ending;
  if (!pick) {
    // Brave and Firefox cannot write to disk bit by bit.
    const url = URL.createObjectURL(await make());
    Object.assign(document.createElement('a'), { href: url, download: full }).click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return full + ' is in your downloads';
  }
  const file = await pick({ suggestedName: full, types: [{ accept: { [mp4 ? 'video/mp4' : 'video/webm']: [ending] } }] });
  await fill(await file.createWritable());
  return clips.length + (clips.length === 1 ? ' clip' : ' clips');
}
