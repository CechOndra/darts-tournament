export const layouts = {
  playerMain: 'Player + inset',
  boardMain: 'Board + inset',
  split: 'Side by side',
  player: 'Player only',
  board: 'Board only',
} as const;
export type Layout = keyof typeof layouts;
export type Corner = 'TL' | 'TR' | 'BL' | 'BR';
export type Source = 'player' | 'board';
type Tile = { source: Source; x: number; y: number; w: number; h: number };

export function replayTiles(layout: Layout, corner: Corner, player: boolean, board: boolean): Tile[] {
  if (!player && !board) return [];
  const full = (source: Source) => ({ source, x: 0, y: 0, w: 1280, h: 720 });
  if (!player || !board) return [full(player ? 'player' : 'board')];
  if (layout === 'board' || layout === 'player') return [full(layout)];
  if (layout === 'split') {
    // Crop the sides of the player view, but retain the entire scoring surface.
    return [
      { source: 'player', x: 0, y: 0, w: 512, h: 720 },
      { source: 'board', x: 516, y: 145, w: 764, h: 430 },
    ];
  }
  const main = layout === 'boardMain' ? 'board' : 'player';
  return [full(main), {
    source: main === 'board' ? 'player' : 'board',
    x: corner.endsWith('L') ? 18 : 830, y: corner.startsWith('T') ? 16 : 461, w: 432, h: 243,
  }];
}

export function paintReplay(ctx: CanvasRenderingContext2D, layout: Layout, corner: Corner,
  player?: HTMLVideoElement, board?: HTMLImageElement, rotateBoard = false) {
  const tiles = replayTiles(layout, corner, !!player, !!board);
  if (layout === 'split') {
    ctx.fillStyle = '#10141b';
    ctx.fillRect(0, 0, 1280, 720);
  }
  for (const { source, x, y, w, h } of tiles) {
    if (tiles.length > 1 && layout !== 'split' && w < 1280) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    }
    const input = source === 'player' ? player! : board!;
    const iw = source === 'player' ? player!.videoWidth : board!.naturalWidth;
    const ih = source === 'player' ? player!.videoHeight : board!.naturalHeight;
    const scale = source === 'player' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
    const dw = Math.min(w, iw * scale), dh = Math.min(h, ih * scale);
    if (dw < w - 1 || dh < h - 1) {
      ctx.fillStyle = '#10141b';
      ctx.fillRect(x, y, w, h);
    }
    const rotate = source === 'board' && rotateBoard;
    if (rotate) {
      ctx.save();
      // Rotate around this tile’s center, including when it is an inset.
      ctx.translate(2 * x + w, 2 * y + h);
      ctx.scale(-1, -1);
    }
    ctx.drawImage(input, (iw - dw / scale) / 2, (ih - dh / scale) / 2, dw / scale, dh / scale,
      x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    if (rotate) ctx.restore();
  }
}
