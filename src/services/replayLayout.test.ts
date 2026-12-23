import { describe, expect, it } from 'vitest';
import { layouts, paintReplay, replayTiles, type Layout } from './replayLayout.ts';

describe('replay composition', () => {
  it('fills the frame with the remaining source for every layout', () => {
    for (const layout of Object.keys(layouts) as Layout[]) {
      for (const source of ['player', 'board']) {
        expect(replayTiles(layout, 'TL', source === 'player', source === 'board')).toEqual([
          { source, x: 0, y: 0, w: 1280, h: 720 },
        ]);
      }
    }
  });

  it('keeps insets inside the frame and can swap the main angle', () => {
    for (const corner of ['TL', 'TR', 'BL', 'BR'] as const) {
      const tiles = replayTiles('playerMain', corner, true, true);
      expect(tiles.map(t => t.source)).toEqual(['player', 'board']);
      const inset = tiles[1]!;
      expect(inset.x < 640).toBe(corner.endsWith('L'));
      expect(inset.y < 360).toBe(corner.startsWith('T'));
      expect(inset.x + inset.w).toBeLessThan(1280);
      expect(inset.y + inset.h).toBeLessThan(720);
      expect(replayTiles('boardMain', corner, true, true).map(t => t.source)).toEqual(['board', 'player']);
    }
  });

  it('rotates only the board about its tile center and restores the player transform', () => {
    const player = { videoWidth: 1280, videoHeight: 720 } as HTMLVideoElement;
    const board = { naturalWidth: 1280, naturalHeight: 720 } as HTMLImageElement;
    for (const layout of Object.keys(layouts) as Layout[]) {
      const tiles = replayTiles(layout, 'BL', true, true);
      const tile = tiles.find(t => t.source === 'board');
      const calls: unknown[] = [];
      const ctx = {
        save: () => calls.push('save'), restore: () => calls.push('restore'),
        translate: (x: number, y: number) => calls.push([x, y]),
        scale: (x: number, y: number) => calls.push([x, y]),
        drawImage: (input: unknown) => calls.push(input === player ? 'player' : 'board'),
        fillRect: () => {},
      } as unknown as CanvasRenderingContext2D;
      paintReplay(ctx, layout, 'BL', player, board, true);
      expect(calls).toEqual(tiles.flatMap<unknown>(t => t === tile
        ? ['save', [2 * t.x + t.w, 2 * t.y + t.h], [-1, -1], 'board', 'restore']
        : ['player']));
      calls.length = 0;
      paintReplay(ctx, layout, 'BL', player, board, false);
      expect(calls).toEqual(tiles.map(t => t.source));
    }
  });

  it('separates the feeds or cuts to a single angle without closing either camera', () => {
    const [left, right] = replayTiles('split', 'BR', true, true);
    expect(left!.x + left!.w).toBeLessThanOrEqual(right!.x);
    expect(replayTiles('player', 'BR', true, true).map(t => t.source)).toEqual(['player']);
    expect(replayTiles('board', 'BR', true, true).map(t => t.source)).toEqual(['board']);
  });
});
