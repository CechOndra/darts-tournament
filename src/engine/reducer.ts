import type { EngineAction, RulesPatch } from './actions.ts';
import { allowedOnSecond, eligible, swapBoards } from './boards.ts';
import { cardsReducer, isCardAction } from './cards.ts';
import { isMatchAction, matchReducer } from './matchReducer.ts';
import { ffaEndLeg, ffaPlayOn, ffaReorder, ffaBull, ffaRestart, ffaSkipWheel, ffaSpin, ffaThrow, ffaUndo } from './ffa.ts';
import { isValidDart } from './scoring.ts';
import { hasStarted } from './selectors.ts';
import { createEmptyState, migrateState, type TournamentState } from './state.ts';
import {
  buildTournament,
  playerPlaceholderName,
  restructureTournament,
  teamPlaceholderName,
} from './tournament.ts';
import { DART_SLOT_STYLES, isHexColor, THEME_BY_ID } from './themes.ts';
import type { GameRules, Match } from './types.ts';

const MAX_NAME = 40;
const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

export function mergeRules(rules: GameRules, patch: RulesPatch): GameRules {
  const { specialRules, ...rest } = patch;
  return {
    ...rules,
    ...rest,
    specialRules: {
      doubleCheckoutBonus: { ...rules.specialRules.doubleCheckoutBonus, ...specialRules?.doubleCheckoutBonus },
      tripleCheckoutBonus: { ...rules.specialRules.tripleCheckoutBonus, ...specialRules?.tripleCheckoutBonus },
      visitCap: { ...rules.specialRules.visitCap, ...specialRules?.visitCap },
    },
  };
}

const isMovable = (m: Match | undefined) => !!m && m.status === 'SCHEDULED';

/** Pure reducer: (state, action) -> new state. Never mutates its inputs; invalid actions are no-ops. */
export function tournamentReducer(input: TournamentState, action: EngineAction): TournamentState {
  const state = migrateState(input);
  if (action.type === 'SET_TWO_BOARDS') {
    if (state.live || state.secondLive || state.meta?.kind || state.ffa || !state.meta) return state;
    return { ...state, twoBoards: action.enabled, secondLive: null };
  }
  if (action.type === 'SET_BOARD_CUTOFF') {
    return state.twoBoards ? { ...state, boardOneOnlyFrom: action.from } : state;
  }
  if (action.board === 2) {
    if (action.type === 'START_MATCH') {
      const match = state.matches.find(m => m.id === action.matchId);
      if (!match || !allowedOnSecond(state, match)) return state;
    }
    if (!state.twoBoards) return state;
    const scoped = swapBoards(state);
    const result = tournamentReducer(scoped, { ...action, board: 1 });
    return result === scoped ? state : swapBoards(result);
  }
  if (action.expectedMatch !== undefined && action.expectedMatch !== (state.live?.matchId ?? null)) return state;
  if (state.twoBoards && action.type === 'START_MATCH') {
    const match = state.matches.find(m => m.id === action.matchId);
    if (!match || !eligible(state, match)) return state;
  }
  if (state.twoBoards && action.type === 'REOPEN_MATCH' && state.secondLive) return state;
  if (action.type === 'START_MATCH') {
    const next = matchReducer(state, action);
    return next.live && !state.live ? { ...next, ready: undefined } : next;
  }
  if (isMatchAction(action)) return matchReducer(state, action);
  if (isCardAction(action)) return cardsReducer(state, action);
  switch (action.type) {
    case 'INITIALIZE':
      return buildTournament(action.setup);

    case 'FFA_THROW': {
      const { ffa } = state;
      return ffa && isValidDart(action) ? { ...state, ffa: ffaThrow(ffa, action) } : state;
    }
    case 'FFA_UNDO':
      return state.ffa ? { ...state, ffa: ffaUndo(state.ffa) } : state;
    case 'FFA_BULL':
      return state.ffa ? { ...state, ffa: ffaBull(state.ffa, action) } : state;
    case 'FFA_SET_PHOTOS':
      return state.ffa ? { ...state, ffa: { ...state.ffa, config: { ...state.ffa.config, photos: action.value } } } : state;
    case 'FFA_RESTART':
      return state.ffa ? { ...state, ffa: ffaRestart(state.ffa), ready: undefined } : state;
    case 'FFA_PLAY_ON':
      return state.ffa ? { ...state, ffa: ffaPlayOn(state.ffa) } : state;
    case 'FFA_END_LEG':
      return state.ffa ? { ...state, ffa: ffaEndLeg(state.ffa) } : state;
    case 'SET_READY': {
      const rest = (state.ready ?? []).filter((s) => s !== action.side);
      return { ...state, ready: action.ready ? [...rest, action.side] : rest };
    }
    case 'FFA_SPIN':
      return state.ffa ? { ...state, ffa: ffaSpin(state.ffa, action.pick, action.at) } : state;
    case 'FFA_SKIP_WHEEL':
      return state.ffa ? { ...state, ffa: ffaSkipWheel(state.ffa, action.rest) } : state;
    case 'FFA_SET_WHEEL_SECONDS':
      return state.ffa && Number.isFinite(action.seconds) ? { ...state, ffa: { ...state.ffa, config: { ...state.ffa.config, wheelSeconds: Math.min(30, Math.max(2, action.seconds)) } } } : state;
    case 'FFA_ORDER':
      return state.ffa ? { ...state, ffa: ffaReorder(state.ffa, action.order) } : state;

    case 'RENAME_TOURNAMENT': {
      const name = cleanName(action.name);
      if (!state.meta || !name) return state;
      return { ...state, meta: { ...state.meta, name } };
    }

    case 'RENAME_TEAM': {
      const index = state.teams.findIndex((t) => t.id === action.teamId);
      if (index === -1) return state;
      const name = cleanName(action.name);
      const teams = state.teams.map((t, i) =>
        i === index ? { ...t, name: name || teamPlaceholderName(index), isPlaceholderName: !name } : t,
      );
      return { ...state, teams };
    }

    case 'RENAME_PLAYER': {
      const player = state.players[action.playerId];
      if (!player) return state;
      const slot = state.teams.find((t) => t.id === player.teamId)?.playerIds.indexOf(player.id) ?? 0;
      const name = cleanName(action.name);
      return {
        ...state,
        players: {
          ...state.players,
          [player.id]: { ...player, name: name || playerPlaceholderName(Math.max(0, slot)), isPlaceholderName: !name },
        },
      };
    }

    case 'SET_TEST_MODE': {
      // A tournament that already has real results cannot become a test one (the simulator would mix in fake darts).
      if (!state.meta || (action.value && hasStarted(state))) return state;
      return { ...state, meta: { ...state.meta, isTest: action.value || undefined } };
    }

    case 'SET_PLAYER_FUT_PHOTO': {
      const player = state.players[action.playerId];
      if (!player) return state;
      return { ...state, players: { ...state.players, [player.id]: { ...player, futPhotoDataUrl: action.futPhotoDataUrl ?? undefined } } };
    }

    case 'SET_PLAYER_NICKNAME': {
      const player = state.players[action.playerId];
      if (!player) return state;
      return { ...state, players: { ...state.players, [player.id]: { ...player, nickname: cleanName(action.nickname) || undefined } } };
    }

    case 'SET_PLAYER_AVATAR': {
      const player = state.players[action.playerId];
      if (!player) return state;
      const { ownProfile: _old, ...rest } = player;
      const next = { ...rest, avatarDataUrl: action.avatarDataUrl, ...(action.own ? { ownProfile: true } : {}) };
      return { ...state, players: { ...state.players, [player.id]: next } };
    }

    case 'SET_TEAM_LOGO':
      if (!state.teams.some((t) => t.id === action.teamId)) return state;
      return { ...state, teams: state.teams.map((t) => (t.id === action.teamId ? { ...t, logoDataUrl: action.logoDataUrl } : t)) };

    case 'UPDATE_TABLE_SETTINGS':
      return { ...state, settings: { ...state.settings, table: { ...state.settings.table, ...action.patch } } };

    case 'APPLY_ROSTER_NAMES': {
      let next = state;
      action.rows.forEach((row, i) => {
        const team = next.teams[i];
        if (!team) return;
        if (row.teamName.trim()) next = tournamentReducer(next, { type: 'RENAME_TEAM', teamId: team.id, name: row.teamName });
        row.playerNames.forEach((pname, p) => {
          const pid = team.playerIds[p];
          if (pid && pname.trim()) next = tournamentReducer(next, { type: 'RENAME_PLAYER', playerId: pid, name: pname });
        });
      });
      return next;
    }

    case 'UPDATE_VISIBILITY':
      return { ...state, settings: { ...state.settings, visibility: { ...state.settings.visibility, ...action.patch } } };

    case 'UPDATE_RULES':
      return { ...state, settings: { ...state.settings, rules: mergeRules(state.settings.rules, action.patch) } };

    case 'SET_GROUP_FORMAT':
      return {
        ...state,
        settings: { ...state.settings, structure: { ...state.settings.structure, groupFormat: action.format } },
        matches: state.matches.map((m) => (m.stage === 'GROUP' && m.status === 'SCHEDULED' ? { ...m, format: action.format } : m)),
      };

    case 'SET_PLAYOFF_FORMAT': {
      const structure = state.settings.structure;
      return {
        ...state,
        settings: {
          ...state.settings,
          structure: {
            ...structure,
            playoff: { ...structure.playoff, formats: { ...structure.playoff.formats, [action.round]: action.format } },
          },
        },
        matches: state.matches.map((m) =>
          m.playoffRound === action.round && m.status === 'SCHEDULED' ? { ...m, format: action.format } : m,
        ),
      };
    }

    case 'RESTRUCTURE':
      try {
        return restructureTournament(state, action.structure);
      } catch {
        return state;
      }

    case 'MOVE_IN_QUEUE': {
      const byId = new Map(state.matches.map((m) => [m.id, m]));
      const i = state.queue.indexOf(action.matchId);
      const j = i + action.delta;
      if (i === -1 || j < 0 || j >= state.queue.length) return state;
      if (!isMovable(byId.get(state.queue[i]!)) || !isMovable(byId.get(state.queue[j]!))) return state;
      const queue = [...state.queue];
      [queue[i], queue[j]] = [queue[j]!, queue[i]!];
      return { ...state, queue };
    }

    case 'SET_NEXT_MATCH': {
      const byId = new Map(state.matches.map((m) => [m.id, m]));
      if (!state.queue.includes(action.matchId) || !isMovable(byId.get(action.matchId))) return state;
      const rest = state.queue.filter((id) => id !== action.matchId);
      // A match already being played stays at the head.
      const lead = rest.filter((id) => byId.get(id)?.status === 'IN_PROGRESS');
      const others = rest.filter((id) => byId.get(id)?.status !== 'IN_PROGRESS');
      return { ...state, queue: [...lead, action.matchId, ...others] };
    }

    case 'SET_SCORER_DUTY_OVERRIDE':
      return { ...state, scorerDutyOverride: action.value };

    case 'ADD_BREAK': {
      const name = cleanName(action.name) || 'Break';
      if (!state.matches.some((m) => m.id === action.afterMatchId)) return state;
      if (state.breaks.some((b) => b.id === action.id)) return state;
      const durationMinutes =
        action.durationMinutes !== null && Number.isFinite(action.durationMinutes) && action.durationMinutes > 0
          ? Math.round(action.durationMinutes)
          : null;
      return {
        ...state,
        breaks: [...state.breaks, { id: action.id, afterMatchId: action.afterMatchId, name, durationMinutes, completed: false }],
      };
    }

    case 'REMOVE_BREAK':
      return { ...state, breaks: state.breaks.filter((b) => b.id !== action.breakId) };

    case 'SET_THEME': {
      if (!THEME_BY_ID[action.theme.preset]) return state;
      const accent = isHexColor(action.theme.accent) ? action.theme.accent : null;
      const secondary = isHexColor(action.theme.secondary) ? action.theme.secondary : null;
      const background = isHexColor(action.theme.background) ? action.theme.background : null;
      return { ...state, settings: { ...state.settings, theme: { preset: action.theme.preset, accent, secondary, background, dartSlots: DART_SLOT_STYLES.includes(action.theme.dartSlots!) ? action.theme.dartSlots : undefined } } };
    }

    case 'UPDATE_MEME_SETTINGS':
      return { ...state, settings: { ...state.settings, memes: { ...state.settings.memes, ...action.patch } } };

    case 'SET_HELP_REQUEST':
      return { ...state, helpRequest: action.request };

    case 'SET_STAGE_OVERLAY':
      return { ...state, stageOverlay: action.overlay };

    case 'SET_FUT_ATTRIBUTES':
      if (action.attributes.length !== 6 || new Set(action.attributes).size !== 6) return state;
      return { ...state, settings: { ...state.settings, futCardAttributes: action.attributes } };

    case 'SET_PIN_VERSION':
      return action.pinVersion > state.security.pinVersion ? { ...state, security: { pinVersion: action.pinVersion } } : state;

    case 'REPLACE_STATE':
      if (!action.state || typeof action.state.schemaVersion !== 'number' || action.state.schemaVersion < 2) {
        throw new Error(`Unsupported backup schema version ${action.state?.schemaVersion}`);
      }
      return migrateState(structuredClone(action.state));

    case 'RESET_STATE':
      return createEmptyState();

    default:
      return state;
  }
}
