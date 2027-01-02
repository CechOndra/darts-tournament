import { checkoutLines } from '../../engine/checkout.ts';
import { legName } from '../../engine/ffaGames.ts';
import { ffaLabels, ffaOut, ffaScore, ordinal, ffaView, type FfaGame } from '../../engine/ffa.ts';
import { MATCH_RULES } from '../../engine/oneOff.ts';
import { dartPoints } from '../../engine/scoring.ts';
import type { FinishType } from '../../engine/types.ts';
import { PlayerBadge, TargetTag } from './FfaBoard.tsx';
import { GearIcons } from './GameIcon.tsx';
import { TennisDots } from './TennisStats.tsx';
import { FinishPanel, LegDots, Photo, px, StageDartboard, Stat, useHeld, VisitWindow } from './StageBoardParts.tsx';

/** Free-for-all stage around a drawn dartboard: everyone at the sides (BOARD), or the thrower large and the rest below (SPOTLIGHT). */
export function FfaStageBoard({ game, routes, spotlight }: { game: FfaGame; routes?: readonly FinishType[]; spotlight: boolean }) {
  const view = ffaView(game);
  const names = ffaLabels(game.config);
  const n = names.length;
  const held = useHeld(game.darts.length, view.visit.length > 0) ? view.latest?.visit : undefined;
  const me = held?.player ?? view.current;
  const darts = held?.darts ?? view.visit;
  const lines = !held && routes?.length !== 0 && view.remaining[me]! <= 170
    ? checkoutLines(view.remaining[me]!, 3 - darts.length, ffaOut(game.config, me), MATCH_RULES.specialRules, routes) : [];
  const last = (i: number) => (view.lastVisit[i] ? (view.lastVisit[i]!.bust ? 'BUST' : view.lastVisit[i]!.scored) : '–');

  const tennis = game.config.game === 'TENNIS';
  /** Averages say nothing in tennis. */
  const stats = (i: number, size: number) => view.gear ? <span style={{ fontSize: px(size * 1.6) }}><GearIcons view={view} i={i} /></span> : !tennis
    && <><Stat label="Avg" value={view.stats[i]!.average.toFixed(1)} size={size} /><Stat label="Last" value={last(i)} size={size} /></>;

  const dots = (i: number, size: number) => <LegDots won={view.legsWon[i]!} need={tennis ? 1 : game.config.legsToWin} size={size} />;
  const photo = (i: number, size: number) => game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) && <Photo name={names[i]!} src={game.config.avatars?.[i] ?? null} size={size} />;

  /** `score`: size of the number; everything else in the card follows it. `narrow`: seven across the bottom, so no picture. */
  const player = (i: number, score: number, narrow = false) => {
    const active = i === me;
    // With two players each has a whole side.
    const tall = score > 200;
    const stat = narrow ? 21 : tall ? 60 : Math.max(30, score / 4.4);
    const head = (
      <div className={`flex w-full min-w-0 items-center ${tall ? 'flex-col' : ''}`} style={{ gap: px(narrow ? 8 : 14) }}>
        {!narrow && photo(i, tall ? 170 : Math.min(84, score * 0.55))}
        <p className={`min-w-0 truncate font-display font-bold uppercase ${tall ? 'max-w-full' : 'flex-1'}`} style={{ fontSize: px(tall ? 64 : Math.min(48, 16 + score / 5)) }}>{names[i]}</p>
        <span style={{ fontSize: px(narrow ? 30 : tall ? 64 : 44) }}><PlayerBadge view={view} i={i} /></span>
        {dots(i, narrow ? 10 : tall ? 24 : 16)}
      </div>
    );
    return (
      <div key={i} aria-current={active} className={`surface relative flex min-h-0 min-w-0 flex-1 flex-col justify-center overflow-hidden ${active ? 'bg-sky-100! text-slate-900 ring-4 ring-sky-500' : ''}`} style={{ padding: `${px(8)} ${px(narrow ? 16 : 28)}`, gap: px(score / 14) }}>
        {tall ? <><TennisDots game={game} view={view} i={i} fontSize={px(38)} className="absolute inset-x-[0.8em] top-[0.7em]" />{head}</>
          : <TennisDots game={game} view={view} i={i} fontSize={px(28)}>{head}</TennisDots>}
        <div className={`flex ${tall ? 'flex-col items-center' : 'items-end justify-between'}`} style={{ gap: px(14) }}>
          <p className="font-display leading-none font-bold tabular-nums" style={{ fontSize: px(String(ffaScore(view, i)).length > 3 ? score * 0.55 : score) }}>{ffaScore(view, i)}</p>
          {/* What sends this player back, or that they are safe, is worth more than the averages. Sized to fit beside a three-digit score. */}
          {view.targets?.[i] && (!held || view.targets[i] === 'SAFE') ? <span style={{ fontSize: px(narrow ? 28 : tall ? 110 : score > 150 ? 42 : score * 0.55) }}><TargetTag view={view} i={i} /></span> : (
            <div className={tall || (score < 100 && !narrow) ? 'flex' : ''} style={{ gap: px(tall ? 60 : 22) }}>
              {stats(i, stat)}
            </div>
          )}
        </div>
      </div>
    );
  };

  const board = <StageDartboard lines={lines} darts={darts} aims={held ? undefined : view.aims} items={held ? undefined : view.items} />;
  const visitWindow = <VisitWindow darts={darts} total={tennis ? null : held ? (held.bust ? 'BUST' : held.scored) : darts.reduce((sum, d) => sum + dartPoints(d), 0)} />;
  const finish = (
    <FinishPanel lines={lines}>
      {held?.call ? held.call : !held && view.hint ? view.hint : held?.checkout ? (held.place! > 1 || view.finished.length ? `${names[held.player]} finishes ${ordinal(held.place!)}` : 'Leg won') : routes?.length === 0 ? `${legName(game.config)} ${view.leg + 1}` : held ? 'Next: ' + names[view.current] : 'No checkout yet'}
    </FinishPanel>
  );

  const seats = names.map((_, i) => i);
  const half = Math.ceil(n / 2);
  const side = (list: number[]) => <div className="flex min-h-0 min-w-0 flex-col" style={{ gap: px(18) }}>{list.map((i) => player(i, half > 3 ? 92 : half > 2 ? 130 : half > 1 ? 190 : 240))}</div>;
  // The next to throw comes first.
  const others = seats.slice(1).map((k) => (me + k) % n);
  return (
    <div className="min-h-0 flex-1" style={{ containerType: 'size' }}>
      {spotlight ? (
        <div className="flex h-full flex-col" style={{ gap: px(20) }}>
          <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: `minmax(0, 1fr) ${px(730)}`, gap: px(28) }}>
            <div aria-current className="surface flex min-h-0 min-w-0 flex-col justify-between bg-sky-100! text-slate-900 ring-4 ring-sky-500" style={{ padding: px(24) }}>
              <TennisDots game={game} view={view} i={me} fontSize={px(34)}>
                <div className="flex w-full min-w-0 items-center" style={{ gap: px(20) }}>
                  {photo(me, 96)}
                  <p className="min-w-0 flex-1 truncate font-display font-bold uppercase" style={{ fontSize: px(64) }}>{names[me]}</p>
                  <span style={{ fontSize: px(64) }}><PlayerBadge view={view} i={me} /></span>
                  {view.targets?.[me] === 'SAFE' && <span style={{ fontSize: px(64) }}><TargetTag view={view} i={me} /></span>}
                  {dots(me, 24)}
                </div>
              </TennisDots>
              <div className="flex items-end justify-between">
                <p className="font-display leading-none font-bold tabular-nums" style={{ fontSize: px(280) }}>{view.scores?.[me] ?? view.remaining[me]}</p>
                <div className="flex flex-col" style={{ gap: px(12) }}>{stats(me, 56)}</div>
              </div>
              <div className="flex flex-col" style={{ gap: px(12) }}>{visitWindow}{finish}</div>
            </div>
            <div className="grid place-items-center"><div style={{ height: px(720) }}>{board}</div></div>
          </div>
          <div className="flex shrink-0" style={{ gap: px(14), height: px(180) }}>{others.map((i) => player(i, others.length > 4 ? 62 : 92, others.length > 4))}</div>
        </div>
      ) : (
        <div className="grid h-full" style={{ gridTemplateColumns: `minmax(0, 1fr) ${px(720)} minmax(0, 1fr)`, gap: px(28) }}>
          {side(seats.slice(0, half))}
          <div className="flex min-h-0 flex-col justify-between"><div className="grid place-items-center"><div style={{ height: px(664) }}>{board}</div></div>{visitWindow}{finish}</div>
          {side(seats.slice(half))}
        </div>
      )}
    </div>
  );
}
