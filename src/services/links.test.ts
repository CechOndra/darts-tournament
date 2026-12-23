import { describe, expect, it } from 'vitest';
import { shareBase } from './links.ts';

const at = (hostname: string, port = ':5173', pathname = '/') => ({ hostname, origin: 'http://' + hostname + port, pathname });

describe('links for other devices', () => {
  it('point to the live site from localhost, and stay put everywhere phones can already reach', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) expect(shareBase(at(host), 'supabase')).toBe('https://cechondra.github.io/darts-tournament/');
    expect(shareBase(at('192.168.1.5'), 'supabase')).toBe('http://192.168.1.5:5173/');
    expect(shareBase({ hostname: 'cechondra.github.io', origin: 'https://cechondra.github.io', pathname: '/darts-tournament/' }, 'supabase')).toBe('https://cechondra.github.io/darts-tournament/');
    // A rehearsal or a LAN game is not on the live site.
    for (const mode of ['loopback', 'local'] as const) expect(shareBase(at('127.0.0.1', ':5186'), mode)).toBe('http://127.0.0.1:5186/');
  });
});
