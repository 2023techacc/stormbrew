import { BOSS_ID, MAP_FLOORS } from '../../src/core/map';
import { Rng } from '../../src/core/rng';
import { currentNode, firstWeather, startFight, type RunState } from '../../src/core/run';
import type { WeatherId } from '../../src/core/types';
import { WEATHER_IDS } from '../../src/core/weather';
import { LAST_ACT } from '../../src/data/acts';
import { smartFight } from './smartplay';

/** How many of the floors ahead are fights, and how much a later act's fights count. */
const FIGHTS_A_FLOOR = 0.6;
const FIGHTS_AN_ACT = 6;
const LATER = 0.7;
/** Fights tried to find the best weather, then again to see what it is worth: the best of many guesses looks too good. */
const TRIES = { find: { fight: 8, boss: 6 }, check: { fight: 12, boss: 8 } };

/** What fights like these cost on average when they start in this weather, in HP. */
function cost(run: RunState, type: 'fight' | 'boss', weather: WeatherId | undefined, seeds: readonly number[]): number {
  let total = 0;
  for (const seed of seeds) {
    const trial = structuredClone(run);
    trial.firstWeather = weather;
    trial.rngState = seed;
    trial.hp = Math.round(trial.maxHp * 0.85);
    trial.potions = [];
    trial.map.nodes.trial = { id: 'trial', floor: MAP_FLOORS - 4, lane: 0, type, next: [BOSS_ID] };
    trial.nodeId = 'trial';
    const { state } = startFight(trial);
    const { hpLost } = smartFight(state);
    const left = state.enemies.reduce((sum, e) => sum + Math.max(0, e.hp), 0) / state.enemies.reduce((sum, e) => sum + e.maxHp, 0);
    total += hpLost + left * 60;
  }
  return total / seeds.length;
}

/**
 * The best weather to start fights in, and the HP it should save over the rest
 * of the run. The fight model knows nothing about it, so quick made-up fights
 * against the enemies of this act are played instead.
 */
export function bestFirstWeather(run: RunState, rng: Rng): { item?: WeatherId; gain: number } {
  const acts = LAST_ACT - run.act;
  const fights = Math.max(0, MAP_FLOORS - 1 - (currentNode(run)?.floor ?? 0)) * FIGHTS_A_FLOOR + acts * FIGHTS_AN_ACT * LATER;
  const bosses = 1 + acts * LATER;
  const trial = ({ fight, boss }: { fight: number; boss: number }) => {
    const seeds = Array.from({ length: fight + boss }, () => rng.int(0, 2 ** 32 - 1));
    return (weather: WeatherId | undefined) =>
      fights * cost(run, 'fight', weather, seeds.slice(0, fight)) + bosses * cost(run, 'boss', weather, seeds.slice(fight));
  };
  const find = trial(TRIES.find);
  const now = firstWeather(run);
  const best = WEATHER_IDS.map((weather) => ({ weather, cost: find(weather) })).reduce((a, b) => (b.cost < a.cost ? b : a));
  if (best.weather === now) return { gain: 0 };
  const check = trial(TRIES.check);
  return { item: best.weather, gain: check(run.firstWeather) - check(best.weather) };
}
