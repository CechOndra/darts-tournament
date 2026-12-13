import { Bot, Play, RotateCcw, Save, Trophy, User } from 'lucide-react';
import { useEffect, useMemo, type Dispatch, type SetStateAction } from 'react';
import { DartKeypad } from '../../components/match/DartKeypad.tsx';
import { Button, Notice } from '../../components/ui.tsx';
import { avg3, BOT_LEVELS, botGameView, botLabel, botThrow, playerThrow, playerUndo, type BotGame, type BotSide } from '../../engine/bot.ts';
import { bestCheckout } from '../../engine/checkout.ts';
import { dartLabel } from '../../engine/scoring.ts';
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
  const botTurn = !view.done && view.turn === 1;
  const botName = game.config.level === null ? 'Custom bot' : `${BOT_LEVELS[game.config.level]!.name} bot`;

  useEffect(() => {
    if (!botTurn) return;
    // A longer pause before the bot's first dart, so your visit stays readable.
    const t = setTimeout(() => setGame((g) => g && botThrow(g)), view.current.length === 0 ? 1100 : 650);
    return () => clearTimeout(t);
  }, [botTurn, game.darts.length, view.current.length, setGame]);

  const column = (i: 0 | 1) => {
    const s = view.sides[i];
    const active = !view.done && view.turn === i;
    const route = i === 0 && active && s.remaining <= 170 ? bestCheckout(s.remaining, 3 - view.current.length, game.config.mode) : null;
    const shown = active ? view.current : (s.last?.darts ?? []);
    return (
      <div className={`surface space-y-2 p-4 ${active ? 'border-accent-gold/70' : 'opacity-80'}`}>
        <p className="flex items-center justify-between gap-2 font-display text-lg tracking-wide uppercase">
          <span className="flex items-center gap-2 truncate">
            {i === 0 ? <User size={18} aria-hidden /> : <Bot size={18} aria-hidden />}
            {i === 0 ? playerName : botName}
          </span>
          <span className="tabular-nums" aria-label="Legs won">{s.legs}</span>
        </p>
        <p className="font-display text-6xl leading-none font-bold tabular-nums">{s.remaining}</p>
        <div className="flex gap-2">
          {[0, 1, 2].map((k) => (
            <span key={k} className={`flex h-9 w-14 items-center justify-center rounded-md border font-mono font-bold ${shown[k] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-lg tracking-wide uppercase">
          {botLabel(game.config)} · Leg {view.leg}
        </p>
        <div className="flex gap-2">
          <Button size="sm" icon={RotateCcw} onClick={onRestart}>Restart</Button>
          <Button size="sm" onClick={onBack}>Back</Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {column(0)}
        {column(1)}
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
        <div className="surface mx-auto h-[26rem] max-w-3xl p-3">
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
      )}
    </div>
  );
}
