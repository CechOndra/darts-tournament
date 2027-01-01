import { seededRandom } from './cardPool.ts';
import type { FfaConfig, FfaView, FfaVisit } from './ffa.ts';
import { hearts, itemAims, pickOne, placeItems, WEAPON_NAME, WEAPONS, type BoardItem, type FxEvent, type Gear, type ItemKind, type Weapon } from './ffaFx.ts';
import { isDoubleDart, type DartInput } from './scoring.ts';

export const KILLER_LIVES = 3;

/** Everything is optional: nothing set is the classic game. */
export interface KillerRules {
  /** Lives at the start, also the most you can have (missing = 3). */
  lives?: number;
  /** Hits on your own number before you are a killer (missing = 1). */
  hits?: number;
  /** One killer at a time: a new one takes the crown from the old one, and hits for two (else such a game takes forever). */
  single?: boolean;
  /** Doubles count twice and triples three times: for lives, for becoming a killer and for healing. */
  power?: boolean;
  /** A killer's own number gives a life back. */
  selfHeal?: boolean;
  /** The players get new numbers every round. */
  moving?: boolean;
  /** What lies on the board, on other numbers every round. */
  items?: ItemKind[];
  /** Percent of attacks that miss by luck. */
  dodge?: number;
  /** Players who are out throw on and come back once, with one life, by hitting their number like a new killer. */
  ghosts?: boolean;
  /** After this many rounds nobody heals and every hit counts double (missing = never). */
  storm?: number;
}

/** The state of one Killer game. partyView feeds it the darts and reads the screens' data from it. */
export function killerGame(config: FfaConfig, names: string[]) {
  const rules = config.killer ?? {};
  const n = names.length;
  const max = rules.lives ?? KILLER_LIVES;
  const need = rules.hits ?? 1;
  const rand = seededRandom(config.seed ?? 1);
  const { doublesOnly } = config;
  let numbers = [...(config.numbers ?? [])];
  let life: number[], killer: boolean[], charge: number[], weapon: (Weapon | null)[], shield: boolean[], back: boolean[], thrown: number[];
  let out: number[] = [];
  let items: BoardItem[] = [];
  let round = 1;
  // Of the visit: lives taken per player, and the big moments.
  let lost = new Map<number, number>();
  let says: string[] = [];

  const storm = () => !!rules.storm && round > rules.storm;
  const layOut = () => {
    items = placeItems(rand, (rules.items ?? []).filter((k) => !storm() || (k !== 'HEART' && k !== 'SHIELD')), numbers);
  };
  const startLeg = () => {
    life = names.map(() => max);
    killer = names.map(() => false);
    charge = names.map(() => 0);
    weapon = names.map(() => null);
    shield = names.map(() => false);
    back = names.map(() => false);
    thrown = names.map(() => 0);
    out = [];
    round = 1;
    layOut();
  };
  startLeg();

  const fx = (visit: FfaVisit, e: FxEvent) => {
    (visit.events ??= []).push(e);
    if (e.say) says.push(e.say);
  };
  const left = (i: number) => (life[i] === 1 ? 'Last life' : `${life[i]} lives left`);
  const heal = (visit: FfaVisit, p: number, by: number, text: string) => {
    const gain = storm() ? 0 : Math.min(by, max - life[p]!);
    if (gain <= 0) return false;
    life[p]! += gain;
    fx(visit, { kind: 'HEAL', who: names[p]!, big: `+${gain}`, text, say: `${names[p]} heals` });
    return true;
  };

  const attack = (visit: FfaVisit, p: number, target: number, strength: number) => {
    const arm = weapon[p];
    weapon[p] = null;
    const twice = storm() ? 2 : 1;
    const victims = [target, ...(arm === 'BOMB' ? names.map((_, i) => i).filter((i) => i !== p && i !== target && life[i]! > 0) : [])];
    let taken = 0;
    for (const i of victims) {
      if (shield[i]) {
        shield[i] = false;
        fx(visit, { kind: 'BLOCK', who: names[i]!, big: 'Blocked', text: `The shield saves ${names[i]}`, say: `${names[i]} blocks` });
        continue;
      }
      if (rules.dodge && rand() * 100 < rules.dodge) {
        fx(visit, { kind: 'DODGE', who: names[i]!, big: 'Dodged', text: `${names[p]} hits thin air`, say: `${names[i]} dodges` });
        continue;
      }
      const hit = Math.min(life[i]!, (i === target ? strength * (rules.single ? 2 : 1) * (arm === 'SWORD' ? 2 : 1) : 1) * twice);
      life[i]! -= hit;
      taken += hit;
      lost.set(i, (lost.get(i) ?? 0) + hit);
      if (life[i]) fx(visit, { kind: 'HIT', who: names[i]!, big: `-${hit}`, text: left(i), say: '' });
      else {
        out.push(i);
        killer[i] = shield[i] = false;
        weapon[i] = null;
        charge[i] = 0;
        fx(visit, { kind: 'OUT', who: names[i]!, big: 'Eliminated', text: `by ${names[p]}`, say: '' });
      }
    }
    if (arm === 'FANGS' && taken) heal(visit, p, taken, 'The fangs drink it');
  };

  const crown = (visit: FfaVisit, p: number) => {
    const old = rules.single ? killer.findIndex(Boolean) : -1;
    if (old >= 0) [killer[old], charge[old]] = [false, 0];
    killer[p] = true;
    fx(visit, { kind: 'KILLER', who: names[p]!, big: 'Killer', text: old >= 0 ? `Takes the crown from ${names[old]}` : 'Now everybody is a target', say: `${names[p]} is a killer` });
  };

  return {
    startLeg,
    /** One dart. Returns the winner once nobody else is alive. */
    dart(p: number, d: DartInput, visit: FfaVisit): number | null {
      if (visit.darts.length === 1) [lost, says] = [new Map(), []];
      const strength = rules.power && !doublesOnly && d.segment <= 20 ? d.multiplier : 1;
      const target = !doublesOnly || isDoubleDart(d) ? numbers.indexOf(d.segment) : -1;
      if (out.includes(p)) {
        // A ghost can only come back.
        if (target === p && (charge[p]! += strength) >= need) {
          out = out.filter((i) => i !== p);
          [life[p], back[p], charge[p]] = [1, true, 0];
          fx(visit, { kind: 'BACK', who: names[p]!, big: 'Back from the dead', text: 'With one life', say: `${names[p]} is back` });
        }
        return null;
      }
      if (target === p) {
        if (killer[p]) {
          if (rules.selfHeal) heal(visit, p, strength, left(p));
        } else if ((charge[p]! += strength) >= need) crown(visit, p);
      } else if (target >= 0 && killer[p] && life[target]! > 0) attack(visit, p, target, strength);
      const item = items.find((x) => x.segment === d.segment);
      if (item) {
        let used = true;
        if (item.kind === 'CHEST') {
          const w = pickOne(rand, WEAPONS);
          weapon[p] = w;
          fx(visit, { kind: 'CHEST', who: names[p]!, big: WEAPON_NAME[w], text: KILLER_WEAPON[w], say: `${names[p]} finds ${w === 'FANGS' ? 'vampire fangs' : `a ${WEAPON_NAME[w].toLowerCase()}`}`, icon: w });
        } else if (item.kind === 'HEART') used = heal(visit, p, 1, 'Found a heart');
        else if (item.kind === 'SHIELD') {
          used = !shield[p];
          shield[p] = true;
          if (used) fx(visit, { kind: 'SHIELD', who: names[p]!, big: 'Shield', text: 'Blocks the next attack', say: `${names[p]} takes the shield` });
        } else if (life[p]! > 1) {
          life[p]!--;
          fx(visit, { kind: 'TRAP', who: names[p]!, big: 'Trap', text: left(p), say: `${names[p]} steps on a trap` });
        } else used = false; // a trap never takes the last life
        if (used) items = items.filter((x) => x !== item); // the next round brings it back somewhere else
      }
      return out.length === n - 1 ? p : null;
    },
    /** The visit is over: what the caller says. */
    call: () => [...new Set(says), ...[...lost].map(([i, k]) => `${names[i]} ${life[i] ? `loses ${k > 1 ? `${k} lives` : 'a life'}` : 'is out'}`)].join('. '),
    /** Who throws after `p`. A new round moves everything that moves. */
    next(p: number, visit: FfaVisit): number {
      thrown[p]!++;
      let q = p;
      do q = (q + 1) % n; while (out.includes(q) && (!rules.ghosts || back[q]));
      if (thrown[q]! >= round) {
        round++;
        if (rules.moving) {
          const all = placeItems(rand, names.map(() => 'TRAP' as const), []).map((x) => x.segment);
          numbers = all;
        }
        layOut();
        if (round === (rules.storm ?? 0) + 1 && rules.storm) fx(visit, { kind: 'STORM', who: `Round ${round}`, big: 'Sudden death', text: 'No healing, every hit counts double', say: 'Sudden death' });
      }
      return q;
    },
    /** Everybody from best to worst once `won` is the last one alive. */
    ranking: (won: number) => [won, ...[...out].reverse()],
    view(current: number): Pick<FfaView, 'scores' | 'badges' | 'hint' | 'aims' | 'items' | 'gear'> {
      const ghost = out.includes(current);
      const ring = doublesOnly ? 2 : 0;
      const number = `${doublesOnly ? 'double ' : ''}${numbers[current]}`;
      const count = need > 1 ? ` (${charge[current]} of ${need})` : '';
      const arm = weapon[current];
      const hunting = killer[current] && !ghost;
      return {
        scores: life.map((k, i) => (k ? hearts(k, max) : rules.ghosts && !back[i] ? 'GHOST' : 'OUT')),
        badges: numbers.map((x, i) => ({ text: `${x}${need > 1 && !killer[i] && (life[i] || (rules.ghosts && !back[i])) ? ` ${charge[i]}/${need}` : ''}`, skull: killer[i]!, label: `Number ${x}${killer[i] ? ', killer' : need > 1 ? `, ${charge[i]} of ${need} hits` : ''}` })),
        hint: ghost ? `Hit ${number} to come back${count}`
          : hunting ? `Hit ${doublesOnly ? 'the double of ' : ''}another number to take a life${arm ? ` with the ${WEAPON_NAME[arm].toLowerCase()}` : ''}`
            : `Hit ${number} to become ${rules.single ? 'the' : 'a'} killer${count}`,
        aims: [...(hunting ? numbers.filter((_, i) => i !== current && life[i]! > 0) : [numbers[current]!]).map((segment) => ({ segment, ring: ring as 0 | 2 })), ...(ghost ? [] : itemAims(items))],
        items: rules.items?.length ? items : undefined,
        gear: rules.items?.length ? names.map((_, i): Gear[] => [...(weapon[i] ? [weapon[i]!] : []), ...(shield[i] ? ['SHIELD' as const] : [])]) : undefined,
      };
    },
  };
}

export const KILLER_WEAPON: Record<Weapon, string> = {
  SWORD: 'Your next hit takes double',
  BOMB: 'Your next hit also hurts everybody else',
  FANGS: 'Your next hit gives you the lives it takes',
};
