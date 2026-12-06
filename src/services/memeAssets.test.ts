import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickVariant } from './memeAssets.ts';

const serve = (files: Record<string, string>) =>
  vi.stubGlobal('fetch', async (url: string) => {
    const type = files[url.split('/memes/')[1]!];
    return { ok: !!type, headers: { get: () => type ?? 'text/html' } };
  });

afterEach(() => vi.unstubAllGlobals());

describe('meme variants', () => {
  it('uses the numbered files, never the same twice in a row, stops at a gap', async () => {
    serve({ 'bust.webp': 'image/webp', 'bust-2.webp': 'image/webp', 'bust-3.mp3': 'audio/mpeg', 'bust-5.webp': 'image/webp' });
    const seen = new Set<string>();
    let prev = '';
    for (let i = 0; i < 40; i++) {
      const name = await pickVariant('bust');
      expect(name).not.toBe(prev);
      prev = name;
      seen.add(name);
    }
    expect([...seen].sort()).toEqual(['bust', 'bust-2', 'bust-3']);
  });

  it('a single file always wins', async () => {
    serve({ 'maximum.webp': 'image/webp' });
    expect(await pickVariant('maximum')).toBe('maximum');
    expect(await pickVariant('maximum')).toBe('maximum');
  });
});
