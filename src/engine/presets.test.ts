import { describe, expect, it } from 'vitest';
import { createEmptyState } from './state.ts';
import { applyStageExtras, MAX_PRESETS, presetSlot, presetsOf, type PresetItem } from './presets.ts';

const item = (name: string, id = name): PresetItem => ({ id, kind: 'PRESET', name, preset: {} as PresetItem['preset'] });

describe('match presets', () => {
  it('keeps at most five; the same name overwrites', () => {
    const five = Array.from({ length: MAX_PRESETS }, (_, i) => item(`P${i}`));
    expect(presetSlot(five, 'New')).toEqual({ id: null, full: true });
    expect(presetSlot(five, ' p2 ')).toEqual({ id: 'P2', full: false });
    expect(presetSlot(five.slice(0, 2), 'New').full).toBe(false);
  });

  it('only picks presets out of the library, by name', () => {
    const lib = [{ id: 'a', kind: 'PLAYER' as const, name: 'Anna' }, item('Zed'), item('Bob')];
    expect(presetsOf(lib).map((p) => p.name)).toEqual(['Bob', 'Zed']);
  });

  it('applies stage extras to a match', () => {
    const s = createEmptyState();
    applyStageExtras(s, { scoreCaller: true, dartSounds: ['MISS'], memes: false, board: true });
    expect(s.settings.visibility.scoreCaller).toBe(true);
    expect(s.settings.visibility.dartSounds).toEqual(['MISS']);
    expect(s.settings.memes?.enabled).toBe(false);
    expect(s.settings.visibility.stageBoard).toBe(true);
    expect(s.settings.visibility.callRequire).toBeUndefined();
  });
});
