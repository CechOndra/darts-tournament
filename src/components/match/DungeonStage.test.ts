import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BOSSES } from '../../engine/boss.ts';
import { ffaThrow, ffaView, newFfa, type FfaGame } from '../../engine/ffa.ts';
import type { Multiplier } from '../../engine/scoring.ts';
import { DungeonStage } from './DungeonStage.tsx';
import { FfaBoard } from './FfaBoard.tsx';

/** One missing name or icon would stop every screen in the middle of a game. */
function playAndDraw(k: number, met: Set<string>) {
  let seed = 7 + k;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const hp = k % 2 > 0;
  let g: FfaGame = newFfa({ game: 'BOSS', names: ['A', 'B', 'C'].slice(0, 2 + (k % 2)), startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed: k, boss: { dungeon: k % 6 > 0, floors: 2, level: 1, lives: hp ? 150 : 6, hp, length: 2, rings: 2, steps: k % 3 > 0, moods: k % 4 > 0, spares: k % 4 > 1, magic: k % 2 > 0, circles: k % 3 > 1, monster: BOSSES[k % 4]!.id } });
  let scene = '';
  for (let i = 0; i < 400; i++) {
    const { boss, winner } = ffaView(g);
    const now = `${boss!.circle?.name} ${boss!.strike?.special === 'MAGIC'} ${boss!.kind} ${boss!.monster?.id} ${boss!.game?.name} ${boss!.choice?.title} ${winner}`;
    if (now !== scene || i % 25 === 0) {
      expect(renderToStaticMarkup(createElement(DungeonStage, { game: g }))).not.toMatch(/undefined|NaN/);
      expect(renderToStaticMarkup(createElement(FfaBoard, { game: g }))).not.toMatch(/undefined|NaN/);
    }
    if (boss!.monster) met.add(boss!.monster.id);
    if (boss!.game) met.add(boss!.game.name);
    if (boss!.circle) met.add('rings');
    if (boss!.strike?.special === 'MAGIC') met.add('magic');
    scene = now;
    if (winner !== null) return;
    const s = Math.floor(rand() * 20) + 1;
    const good = boss!.play?.targets[0]?.segments[0] ?? (boss!.strike && !boss!.strike.dodged ? boss!.strike.zone[0] : undefined);
    const d = rand() < 0.7 && good ? { segment: good, multiplier: 1 as Multiplier } : { segment: s, multiplier: (Math.floor(rand() * 3) + 1) as Multiplier };
    g = ffaThrow(g, { ...d, x: 0, y: -0.5 });
  }
}

describe('the screens of the monster game', () => {
  it('can be drawn at every moment', () => {
    const met = new Set<string>();
    for (let k = 0; k < 12; k++) playAndDraw(k, met);
    expect(met.size).toBeGreaterThan(14);
    expect([...met]).toEqual(expect.arrayContaining(['bat', 'rings', 'magic']));
  }, 60_000);
});
