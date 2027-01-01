import { Bot, Play, RotateCcw, Save, Target, Trophy, User } from 'lucide-react';
import { useEffect, useMemo, type Dispatch, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import { keypadHeight, PLAY_KEYPAD, PLAY_SCREEN, PLAY_TOP } from './playScreen.ts';
import { DartKeypad } from '../../components/match/DartKeypad.tsx';
import { VisitTotalInput } from '../../components/match/VisitTotalInput.tsx';
import { Dartboard, useBoardPref } from '../../components/Dartboard.tsx';
import { Button, Notice } from '../../components/ui.tsx';
import { avg3, BOT_LEVELS, botGameView, botLabel, botThrow, playerThrow, playerUndo, type BotGame, type BotSide } from '../../engine/bot.ts';
import { bestCheckout } from '../../engine/checkout.ts';
import { exact } from '../../engine/drills.ts';
import { dartLabel } from '../../engine/scoring.ts';
import { PracticeBoard } from '../scorer/PracticeBoard.tsx';
import type { useKeypadPrefs } from '../../hooks/useKeypadPrefs.ts';

const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}% (${n}/${of})` : '-');

/** A practice match against the bot: you score on the keypad, the bot throws its darts one by one. */
export function BotMatch({
  game,
  setGame,
  playerName,
  keypad,
  onRestart,
  onBack,
  onSave,
  saved,
  busy,
  error,
}: {
  game: BotGame;
  setGame: Dispatch<SetStateAction<BotGame | null>>;
  playerName: string;
  keypad: ReturnType<typeof useKeypadPrefs>;
  onRestart: () => void;
  onBack: () => void;
  onSave: (() => void) | null;
  saved: boolean;
  busy: boolean;
  error: string | null;
}) {
  const view = useMemo(() => botGameView(game), [game]);
  const [board, setBoard] = useBoardPref();
  const botTurn = !view.done && view.turn === 1;
  const botName = game.config.level === null ? 'Custom bot' : `${BOT_LEVELS[game.config.level]!.name} bot`;

  useEffect(() => {
    if (!botTurn) return;
    // A longer pause before the bot's first dart, so your visit stays readable.
    const t = setTimeout(() => setGame((g) => g && botThrow(g)), (view.current.length === 0 ? 1100 : 650) * (game.config.pace ?? 1));
    return () => clearTimeout(t);
  }, [botTurn, game.darts.length, view.current.length, setGame]);

  const you = view.sides[0];
  const yourRoute = !view.done && view.turn === 0 && you.remaining <= 170 ? bestCheckout(you.remaining, 3 - view.current.length, game.config.mode) : null;

  const column = (i: 0 | 1) => {
    const s = view.sides[i];
    const active = !view.done && view.turn === i;
    const route = i === 0 ? yourRoute : null;
    const shown = active ? view.current : (s.last?.darts ?? []);
    return (
      <div className={`surface space-y-1 p-2 sm:space-y-2 sm:p-4 short:space-y-1 short:p-2 ${active ? 'border-accent-gold/70' : 'opacity-80'}`}>
        <p className="flex items-center justify-between gap-2 font-display text-lg tracking-wide uppercase">
          <span className="flex items-center gap-2 truncate">
            {i === 0 ? <User size={18} aria-hidden /> : <Bot size={18} aria-hidden />}
            {i === 0 ? playerName : botName}
          </span>
          <span className="tabular-nums" aria-label="Legs won">{s.legs}</span>
        </p>
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-5xl leading-none sm:text-6xl short:text-4xl font-bold tabular-nums">{s.remaining}</p>
          {board && route && <Dartboard aims={[exact(route.darts[0]!)]} className="w-16 shrink-0 sm:w-36 lg:hidden short:hidden" />}
        </div>
        <div className="flex gap-2">
          {[0, 1, 2].map((k) => (
            <span key={k} className={`flex h-8 w-11 items-center sm:h-9 sm:w-14 short:h-7 short:w-10 justify-center rounded-md border font-mono font-bold ${shown[k] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
              {shown[k] ? dartLabel(shown[k]!) : ''}
            </span>
          ))}
          {!active && s.last && <span className="self-center text-sm text-text-muted">{s.last.bust ? 'BUST' : s.last.scored}</span>}
        </div>
        <p className="text-sm text-text-muted">
          Avg {avg3(s.points, s.darts).toFixed(1)}
          {route && <span className="ml-3 font-mono text-accent-gold">{route.labels.join('  ')}</span>}
        </p>
      </div>
    );
  };

  const stat = (label: string, f: (s: BotSide) => string) => (
    <tr key={label}>
      <th className="py-1 pr-4 text-left font-normal text-text-muted">{label}</th>
      <td className="py-1 pr-4 font-semibold tabular-nums">{f(view.sides[0])}</td>
      <td className="py-1 font-semibold tabular-nums">{f(view.sides[1])}</td>
    </tr>
  );

  return (
    <div className={PLAY_SCREEN}>
      <div className={PLAY_TOP}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 basis-32 truncate font-display tracking-wide uppercase sm:text-lg">
          Leg {view.leg} · {botLabel(game.config)}
        </p>
        <Button size="sm" icon={Target} aria-label={board ? 'Hide board' : 'Board'} aria-pressed={board} onClick={() => setBoard(!board)}><span className="hidden sm:inline short:hidden">{board ? 'Hide board' : 'Board'}</span></Button>
        <Button size="sm" icon={RotateCcw} aria-label="Restart" onClick={onRestart}><span className="hidden sm:inline short:hidden">Restart</span></Button>
        <Button size="sm" onClick={onBack}>Back</Button>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:pointer-coarse:w-auto">
          {/* AutoDarts runs on the laptop, so phones do not get the button. */}
          <div className="max-sm:pointer-coarse:hidden short:pointer-coarse:hidden">
            <PracticeBoard
              turn={(clear) => (view.done || view.turn !== 0 ? null : clear && view.current.length ? 'incomplete' : `${view.leg}/${view.owners.length - view.current.length}`)}
              score={(dart) => flushSync(() => setGame((g) => g && playerThrow(g, dart)))}
            />
          </div>
        {game.config.tossed && view.leg === 1 && (
          <p role="status" className="rounded-full bg-accent-gold/20 px-3 py-1 text-sm font-semibold">
            Coin toss: {game.config.botStarts ? botName : playerName} throws first
          </p>
        )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {column(0)}
        {column(1)}
      </div>
      {!view.done && (
        <VisitTotalInput
          remaining={you.remaining}
          mode={game.config.mode}
          disabled={botTurn || view.current.length > 0}
          onDarts={(darts) => setGame((g) => g && darts.reduce(playerThrow, g))}
        />
      )}
      </div>
      {view.done ? (
        <div className="surface space-y-3 p-4">
          <p className="flex items-center gap-2 font-display text-2xl">
            <Trophy className="text-accent-gold" aria-hidden />
            {view.winner === 0 ? `${playerName} wins` : `${botName} wins`} {view.sides[0].legs}-{view.sides[1].legs}
          </p>
          <table className="text-sm">
            <thead>
              <tr className="text-xs text-text-muted uppercase">
                <th />
                <th className="pr-4 text-left">{playerName}</th>
                <th className="text-left">{botName}</th>
              </tr>
            </thead>
            <tbody>
              {stat('3-dart average', (s) => avg3(s.points, s.darts).toFixed(1))}
              {stat('Checkout %', (s) => pct(s.finishes, s.atFinish))}
              {stat('Best leg', (s) => (s.bestLeg ? `${s.bestLeg} darts` : '-'))}
              {stat('Highest finish', (s) => (s.highFinish ? String(s.highFinish) : '-'))}
            </tbody>
          </table>
          {!onSave && <Notice>Pick a player on the previous screen to save results.</Notice>}
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={Save} busy={busy} disabled={!onSave || saved} onClick={() => onSave?.()}>{saved ? 'Saved' : 'Save result'}</Button>
            <Button icon={Play} onClick={onRestart}>Play again</Button>
            <Button onClick={onBack}>Done</Button>
          </div>
        </div>
      ) : (
        <div className={PLAY_KEYPAD}>
        <div className="surface max-h-[36rem] max-w-3xl flex-1 p-2 sm:p-3 short:p-2" style={keypadHeight(keypad.layout)}>
          <DartKeypad
            layout={keypad.layout}
            stickyModifier={keypad.prefs.stickyModifier}
            bullLabels={keypad.bullLabels}
            disabled={botTurn}
            onDart={(segment, multiplier) => setGame((g) => g && playerThrow(g, { segment, multiplier }))}
            onUndo={() => setGame((g) => g && playerUndo(g))}
            canUndo={view.owners.includes(0)}
          />
        </div>
        {/* Wide screens: always there (so the keypad does not jump), lit when you have a finish. */}
        {board && <Dartboard aims={yourRoute ? [exact(yourRoute.darts[0]!)] : []} className="hidden max-h-[26rem] shrink-0 lg:block" />}
        </div>
      )}
    </div>
  );
}
