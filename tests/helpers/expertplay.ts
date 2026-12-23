import { canTakeCover, endTurn, hasRelic, isAlive } from '../../src/core/combat';
import { Rng } from '../../src/core/rng';
import type { CombatEvent, CombatState, LastingId } from '../../src/core/types';
import { findBrew } from '../../src/core/brewing';
import { FORECAST_LENGTH, blockPersists, skyWeather } from '../../src/core/weather';
import { cloneCombat } from './clone';
import { LASTING_VALUE, apply, burnTotal, candidates, effectsValue, type Action, type TurnPlayer } from './smartplay';

/**
 * A stronger computer player for fights. The heuristic player (smartplay.ts)
 * picks one card at a time and looks to the end of the round; this one:
 * - only uses what a person can see. It imagines several versions of what is
 *   hidden (the order of the draw pile, the sky after the forecast, where
 *   lightning strikes) and picks what is best on average;
 * - searches whole turns, so it finds combinations of cards;
 * - plays its best few ideas a few turns ahead in each imagined version.
 */
export interface SearchOptions {
  /** How many versions of the hidden things to imagine for each decision. */
  worlds: number;
  /** How many partly played turns to keep at each step of the search. */
  width: number;
  /** How many first moves to play further ahead, and for how many turns. */
  finalists: number;
  turnsAhead: number;
  weights: Weights;
}

/** What a position is worth, in player HP. */
export interface Weights {
  /** Each HP (and most of each Block) an enemy has left. */
  enemyHp: number;
  /** Each enemy still standing. */
  enemy: number;
  /** Losing the fight, which ends the run. */
  loss: number;
  potion: number;
  /** Each point of Block that lasts to the next turn. */
  block: number;
  /** What the cauldron would brew, as a share of the brew's worth. */
  cauldron: number;
  weak: number;
  /** Weak lasts a turn a point, so more than this many add nothing. */
  weakCap: number;
  lasting: number;
}

export const WEIGHTS: Weights = { enemyHp: 0.35, enemy: 12, loss: 200, potion: 8, block: 0.4, cauldron: 0.3, weak: 1, weakCap: 2, lasting: 1 };

/**
 * How good a position is after the enemies have acted: the HP the player should
 * have left when the fight ends. Unlike the heuristic player's score, a win is
 * worth no more than a fight about to be won, so winning quickly in one
 * imagined version doesn't outweigh the HP lost in all the others.
 */
export function evaluate(s: CombatState, w: Weights): number {
  const p = s.player;
  if (s.status === 'lost') return -w.loss;
  let value = p.hp + s.potions.length * w.potion;
  if (s.status === 'won') return value;
  value -= burnTotal(p.statuses.burn) + (p.statuses.weak ?? 0) * w.weak;
  if (blockPersists(s.weather.current)) value += p.block * w.block;
  let hp = 0;
  let maxHp = 0;
  let living = 0;
  for (const e of s.enemies) {
    maxHp += e.maxHp;
    if (!isAlive(e)) continue;
    living += 1;
    hp += e.hp;
    value -= w.enemy + (e.hp + e.block * 0.8) * w.enemyHp;
    value += Math.min(e.hp, burnTotal(e.statuses.burn)) * w.enemyHp + Math.min(e.statuses.weak ?? 0, w.weakCap) * w.weak + (e.spoiled ? 3 : 0);
  }
  for (const id in s.lasting) value += (LASTING_VALUE[id as LastingId] * (s.lasting[id as LastingId] ?? 0) * w.lasting * hp) / maxHp;
  if (s.cauldron.length) value += effectsValue(findBrew(s.cauldron).recipe.effects, living) * w.cauldron;
  return value + s.bottleNext * 2;
}

export const EXPERT: SearchOptions = { worlds: 4, width: 4, finalists: 3, turnsAhead: 1, weights: WEIGHTS };

/**
 * Without playing ahead. With decks the fight model chose (plannedRun.ts) this
 * won more runs than EXPERT, and it is the player the model learned from.
 */
export const EXPERT_ONE_TURN: SearchOptions = { ...EXPERT, finalists: 0, turnsAhead: 0 };

/**
 * A copy of the fight where everything the player can't see is made up. The
 * hidden cards are sorted before they are shuffled, so nothing about their real
 * order can reach a decision.
 */
export function imagine(s: CombatState, rng: Rng): CombatState {
  const c = cloneCombat(s);
  c.rngState = rng.int(0, 2 ** 32 - 1);
  c.drawPile = rng.shuffle(c.drawPile.sort((a, b) => a.uid - b.uid));
  const visible = hasRelic(s, 'barometer') ? 2 : 1;
  const hidden = rng.shuffle([...c.weather.forecast.slice(visible), ...c.weather.skyPile].sort());
  const forecast = c.weather.forecast.slice(0, visible);
  while (forecast.length < FORECAST_LENGTH && hidden.length) {
    // The sky never forecasts the same weather twice in a row if it can help it.
    const last = forecast.at(-1);
    const next = hidden.findIndex((card) => last === undefined || skyWeather(card) !== skyWeather(last));
    forecast.push(...hidden.splice(Math.max(0, next), 1));
  }
  c.weather.forecast = forecast;
  c.weather.skyPile = hidden;
  return c;
}

/** The first move of a plan: an action, or ending the turn out in the open or under cover. */
type Move = { action: Action } | { action?: undefined; exposed: boolean };

const moveKey = (m: Move) => (m.action ? `${m.action.kind}:${'uid' in m.action ? m.action.uid : m.action.index}:${m.action.target ?? ''}` : `end:${m.exposed}`);

interface Plan {
  move: Move;
  value: number;
  /** The fight once this turn has ended (or the fight is over). */
  after: CombatState;
}

/** What makes two positions in a turn the same: the order cards were played in doesn't matter. */
function signature(s: CombatState): string {
  const hand = s.hand.map((c) => c.uid).sort((a, b) => a - b);
  const enemies = s.enemies.map((e) => `${e.hp},${e.block},${e.statuses.burn ?? 0},${e.statuses.weak ?? 0},${e.cauldron.join('')},${e.spoiled}`);
  const p = s.player;
  return [hand, p.energy, p.hp, p.block, s.cauldron, s.weather.current, enemies, s.potions, s.bottleNext, s.doubleNext, s.drawPile.length].join('|');
}

/** Ends the turn in a copy, in this stance. */
function ended(s: CombatState, exposed: boolean): CombatState {
  const c = cloneCombat(s);
  c.player.exposed = exposed;
  endTurn(c);
  return c;
}

/** Searches one turn in an imagined fight: the best plan found for each first move. */
function searchTurn(start: CombatState, width: number, weights: Weights): Map<string, Plan> {
  const plans = new Map<string, Plan>();
  const offer = (move: Move, after: CombatState): number => {
    const value = evaluate(after, weights);
    const key = moveKey(move);
    if (value > (plans.get(key)?.value ?? -Infinity)) plans.set(key, { move, value, after });
    return value;
  };
  /** Considers stopping here; returns how good that would be. */
  const stop = (s: CombatState, first?: Move): number => {
    if (s.status !== 'playing') return offer(first ?? { exposed: s.player.exposed }, s);
    const stances = canTakeCover(s) ? [true, false] : [true];
    return Math.max(...stances.map((exposed) => offer(first ?? { exposed }, ended(s, exposed))));
  };

  stop(start);
  let beam: { state: CombatState; first?: Move }[] = [{ state: start }];
  const seen = new Set<string>();
  for (let step = 0; step < 15 && beam.length; step++) {
    const next: { state: CombatState; first: Move; value: number }[] = [];
    for (const node of beam) {
      for (const action of candidates(node.state)) {
        const state = cloneCombat(node.state);
        if (!apply(state, action)) continue;
        const first = node.first ?? { action };
        const key = signature(state);
        // The same position by another order adds nothing (but every first move is worth knowing).
        if (node.first && seen.has(key)) continue;
        seen.add(key);
        const value = stop(state, first);
        if (state.status === 'playing') next.push({ state, first, value });
      }
    }
    beam = next.sort((a, b) => b.value - a.value).slice(0, width);
  }
  return plans;
}

/** Plays on for a few turns in an imagined fight, one quick turn at a time, and scores where it ends. */
function playAhead(from: CombatState, turns: number, weights: Weights): number {
  let s = from;
  for (let turn = 0; turn < turns && s.status === 'playing'; turn++) {
    let best: Plan | undefined;
    for (const plan of searchTurn(s, 1, weights).values()) if (!best || plan.value > best.value) best = plan;
    if (!best) break;
    s = best.after;
  }
  return evaluate(s, weights);
}

/** Chooses the next move: the one that is best on average over the imagined versions of the fight. */
export function chooseMove(s: CombatState, options: SearchOptions, rng: Rng): Move {
  const searched = Array.from({ length: options.worlds }, () => searchTurn(imagine(s, rng), options.width, options.weights));
  const mean = (key: string, value: (plan: Plan) => number) =>
    searched.reduce((sum, plans) => {
      const plan = plans.get(key);
      return sum + (plan ? value(plan) : -1000);
    }, 0) / searched.length;
  const keys = [...new Set(searched.flatMap((plans) => [...plans.keys()]))];
  const ranked = keys.map((key) => ({ key, value: mean(key, (p) => p.value) })).sort((a, b) => b.value - a.value);
  let best = ranked[0];
  if (options.turnsAhead > 0 && ranked.length > 1) {
    best = ranked
      .slice(0, options.finalists)
      .map(({ key }) => ({ key, value: mean(key, (p) => playAhead(p.after, options.turnsAhead, options.weights)) }))
      .reduce((a, b) => (b.value > a.value ? b : a));
  }
  const found = searched.map((plans) => plans.get(best?.key ?? '')).find((plan) => plan !== undefined);
  return found?.move ?? { exposed: s.player.exposed };
}

/** A player that searches this hard. */
export function expertTurn(options: SearchOptions = EXPERT): TurnPlayer {
  return (s) => {
    const events: CombatEvent[] = [];
    // Its imagination has its own randomness, so it learns nothing from the fight's.
    const rng = new Rng((s.turn * 7919 + s.player.hp * 104729 + s.enemies.reduce((sum, e) => sum + e.hp, 0) * 31) >>> 0);
    for (let step = 0; step < 20 && s.status === 'playing' && s.enemies.some(isAlive); step++) {
      const move = chooseMove(s, options, rng);
      if (!move.action) {
        s.player.exposed = move.exposed;
        break;
      }
      const played = apply(s, move.action);
      if (!played) break;
      events.push(...played);
    }
    return events;
  };
}
