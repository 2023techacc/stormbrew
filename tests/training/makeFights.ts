import { readFileSync, writeFileSync } from 'node:fs';
import { BOSS_ID } from '../../src/core/map';
import { beltSize, canTune, createRun, startFight, type RunState } from '../../src/core/run';
import { Rng } from '../../src/core/rng';
import { WEATHER_IDS } from '../../src/core/weather';
import { RARE_POOL, REWARD_POOL } from '../../src/data/cards';
import { DISTILLED_CARDS } from '../../src/data/distilled';
import { LADDER_IDS, NO_LEVELS, maxLevel, type Levels } from '../../src/data/levels';
import { POTION_POOL } from '../../src/core/run';
import { BOSS_RELIC_POOL, RELIC_POOL } from '../../src/data/relics';
import { SKY_POOL } from '../../src/data/sky';
import { EXPERT_ONE_TURN, expertTurn } from '../helpers/expertplay';
import { FEATURE_NAMES, enemiesFeature, fuelsOf, runFeatures } from '../helpers/fightFeatures';
import { FightModel, type FightModelData } from '../helpers/fightModel';
import { plannedPolicy } from '../helpers/plannedRun';
import { smartFight, smartRun } from '../helpers/smartplay';

/**
 * Makes training data for the fight model: fights with made-up decks, relics,
 * skies and weather levels, played by the expert, and what each one cost. The
 * runs are random rather than real ones, so a card can't look good just because
 * it tends to be in decks that were winning anyway. Given a trained model, most
 * runs are instead ones played with it, each changed a little at random, so the
 * next model learns more about the decks that good choices lead to.
 *
 * See tests/training/README.md. Arguments: output file, seed, minutes, model.
 */
const [, , out = 'fights.txt', seed = '1', minutes = '1', modelFile] = process.argv;

const ELEMENTS = ['fire', 'water', 'earth', 'air', 'spark', 'frost'] as const;

function randomLevels(rng: Rng): Levels {
  const levels = { ...NO_LEVELS };
  const kind = rng.next();
  // Many hard ones: the expert seldom loses the others, and the model has to learn what loses fights.
  if (kind < 0.5) for (const id of LADDER_IDS) levels[id] = rng.int(5, maxLevel(id));
  else if (kind < 0.8) for (const id of LADDER_IDS) if (rng.next() < 0.6) levels[id] = rng.int(0, maxLevel(id));
  return levels;
}

/** The cards that go together, for each element, weather and way to build a deck. */
const THEMES: readonly string[][] = (() => {
  const themes = new Map<string, string[]>();
  for (const id of [...REWARD_POOL, ...RARE_POOL]) for (const fuel of fuelsOf(id)) themes.set(fuel, [...(themes.get(fuel) ?? []), id]);
  return [...themes.values()].filter((cards) => cards.length >= 4);
})();

function randomRun(rng: Rng): RunState {
  const levels = randomLevels(rng);
  const run = createRun(rng.int(0, 2 ** 32 - 1), levels);
  const act = rng.int(1, 3);
  run.act = act;
  // Drawing from a few kinds of card makes decks with several copies, as people build them.
  const common = rng.shuffle(REWARD_POOL).slice(0, rng.int(5, REWARD_POOL.length));
  const rare = rng.shuffle(RARE_POOL).slice(0, rng.int(2, RARE_POOL.length));
  const distilled = rng.shuffle(Object.keys(DISTILLED_CARDS)).slice(0, rng.int(3, 12));
  for (let i = rng.int(0, act === 1 ? 3 : 7); i > 0; i--) run.deck.splice(rng.int(0, run.deck.length - 1), 1);
  const [least, most] = act === 1 ? [0, 8] : act === 2 ? [4, 16] : [6, 24];
  // Half of the decks are built around something, or cards would seldom meet the ones they go with.
  const theme = rng.next() < 0.5 ? rng.pick(THEMES) : undefined;
  for (let i = rng.int(least, most); i > 0; i--) {
    const kind = rng.next();
    run.deck.push({ id: theme && rng.next() < 0.6 ? rng.pick(theme) : rng.pick(kind < 0.55 ? common : kind < 0.8 ? distilled : rare) });
  }
  while (run.deck.length < 5) run.deck.push({ id: rng.pick(common) });
  for (const card of run.deck) if (rng.next() < 0.12) card.infusion = rng.pick(ELEMENTS);
  for (const card of run.deck) if (canTune(card) && rng.next() < 0.25) card.tuned = true;
  run.relics.push(...rng.shuffle(RELIC_POOL).slice(0, rng.int(act - 1, act * 3 + 1)));
  run.relics.push(...rng.shuffle(BOSS_RELIC_POOL).slice(0, act - 1));
  for (let i = rng.int(0, 2); i > 0; i--) run.sky.splice(rng.int(0, run.sky.length - 1), 1);
  for (let i = rng.int(0, 3); i > 0; i--) run.sky.push(rng.pick(SKY_POOL));
  run.weatherChoices = [rng.pick(WEATHER_IDS)];
  run.potions = Array.from({ length: rng.int(0, beltSize(run)) }, () => rng.pick(POTION_POOL));
  run.maxHp += rng.int(-1, 3) * 5 + (run.relics.includes('heartyStew') ? 10 : 0);
  run.hp = Math.round(run.maxHp * (0.5 + 0.5 * rng.next()));
  const kind = rng.next();
  const type = kind < 0.6 ? 'fight' : kind < 0.8 ? 'elite' : 'boss';
  run.map.nodes.test = { id: 'test', floor: rng.next() < 0.3 ? 0 : 5, lane: 0, type, next: [BOSS_ID] };
  run.nodeId = 'test';
  return run;
}

/** Moments from a run played with the model, about to fight, each changed a little. */
function playedRuns(rng: Rng, model: FightModel): RunState[] {
  const policy = plannedPolicy(model);
  const moments: RunState[] = [];
  smartRun(rng.int(0, 2 ** 32 - 1), randomLevels(rng), play, {
    ...policy,
    pickNode(run, policyRng) {
      const id = policy.pickNode(run, policyRng);
      const type = id && run.map.nodes[id]?.type;
      if (id && (type === 'fight' || type === 'elite' || type === 'boss')) moments.push({ ...structuredClone(run), nodeId: id });
      return id;
    },
  });
  // Playing the run takes longer than its fights, so each moment is used a few times, changed differently.
  const runs = moments.flatMap((run) => [run, structuredClone(run), structuredClone(run)]);
  for (const run of runs) {
    for (let i = rng.int(0, 2); i > 0 && run.deck.length > 5; i--) run.deck.splice(rng.int(0, run.deck.length - 1), 1);
    for (let i = rng.int(0, 3); i > 0; i--) {
      const kind = rng.next();
      run.deck.push({ id: rng.pick(kind < 0.5 ? REWARD_POOL : kind < 0.75 ? RARE_POOL : Object.keys(DISTILLED_CARDS)) });
    }
    // Some of them turn into decks built around something.
    if (rng.next() < 0.35) {
      const theme = rng.pick(THEMES);
      for (let i = rng.int(3, 7); i > 0; i--) {
        run.deck.splice(rng.int(0, run.deck.length - 1), 1);
        run.deck.push({ id: rng.pick(theme) });
      }
    }
    if (rng.next() < 0.5) rng.pick(run.deck).infusion = rng.pick(ELEMENTS);
    for (const card of run.deck) if (canTune(card) && rng.next() < 0.3) card.tuned = true;
    if (rng.next() < 0.4) run.relics.push(...rng.shuffle(RELIC_POOL.filter((id) => !run.relics.includes(id))).slice(0, 1));
    if (rng.next() < 0.3) run.sky.push(rng.pick(SKY_POOL));
    run.weatherChoices = [rng.pick(WEATHER_IDS)];
    run.hp = Math.max(1, Math.round(run.maxHp * (0.3 + 0.7 * rng.next())));
  }
  return rng.shuffle(runs);
}

const rng = new Rng(Number(seed));
const play = expertTurn(EXPERT_ONE_TURN);
const model = modelFile ? new FightModel(JSON.parse(readFileSync(modelFile, 'utf8')) as FightModelData) : undefined;
const waiting: RunState[] = [];
const end = Date.now() + Number(minutes) * 60_000;
const lines = [FEATURE_NAMES.join(',')];
while (Date.now() < end) {
  if (model && !waiting.length) waiting.push(...playedRuns(rng, model));
  const run = (model && rng.next() < 0.8 && waiting.pop()) || randomRun(rng);
  const [weather = 'clear'] = run.weatherChoices;
  const x = runFeatures(run, weather);
  const potions = run.potions.length;
  const { state } = startFight(run, weather);
  x[enemiesFeature(state.enemies.map((e) => e.defId))] = 1;
  const stats = smartFight(state, play);
  const left = state.enemies.reduce((sum, e) => sum + Math.max(0, e.hp), 0) / state.enemies.reduce((sum, e) => sum + e.maxHp, 0);
  // Potions made in the fight count for the player, not against them.
  const potionsLost = potions - state.potions.length;
  // Each line: won, HP lost, potions lost (negative if gained), enemy HP left (share), then the features that aren't 0.
  const features = [...x].flatMap((v, i) => (v ? [`${i}:${+v.toFixed(4)}`] : []));
  lines.push([+stats.won, stats.hpLost, potionsLost, +left.toFixed(3), ...features].join(' '));
}
writeFileSync(out, lines.join('\n') + '\n');
console.log(`${lines.length - 1} fights`);
