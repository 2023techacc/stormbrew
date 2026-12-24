import { appendFileSync, writeFileSync } from 'node:fs';
import { Rng } from '../../src/core/rng';
import { startFight, type RunState } from '../../src/core/run';
import { RARE_POOL, REWARD_POOL } from '../../src/data/cards';
import { DISTILLED_CARDS } from '../../src/data/distilled';
import { LADDER_IDS, NO_LEVELS, maxLevel } from '../../src/data/levels';
import { BOSS_RELIC_POOL, RELIC_POOL } from '../../src/data/relics';
import { EXPERT_ONE_TURN, expertTurn } from '../helpers/expertplay';
import { trainedPolicy } from '../helpers/plannedRun';
import { smartFight, smartRun } from '../helpers/smartplay';

/**
 * Measures what cards and relics are worth by playing the same fights with and
 * without them, so it doesn't depend on what the fight model believes. Fights
 * come from runs of the planned player; cards are added twice, and boss relics
 * replace the ones the run had.
 *
 * Arguments: output file, seed, minutes, then what to measure: `cards`, `boss`,
 * `relics`, `distilled`, or ids. Each output line: the fight, the act, what was
 * added, and its cost. measureContent.py sums them up.
 */
const [, , out = 'content.txt', seed = '1', minutes = '1', ...what] = process.argv;
const GROUPS: Record<string, readonly string[]> = {
  cards: ['strike', 'defend', ...REWARD_POOL, ...RARE_POOL],
  boss: BOSS_RELIC_POOL,
  relics: RELIC_POOL,
  distilled: Object.keys(DISTILLED_CARDS),
};
const ids = what.flatMap((w) => GROUPS[w] ?? [w]);
const isRelic = (id: string) => BOSS_RELIC_POOL.includes(id) || RELIC_POOL.includes(id);

const rng = new Rng(Number(seed));
const play = expertTurn(EXPERT_ONE_TURN);
const policy = trainedPolicy();

function moments(): RunState[] {
  const found: RunState[] = [];
  const levels = { ...NO_LEVELS };
  if (rng.next() < 0.5) for (const id of LADDER_IDS) levels[id] = rng.int(0, maxLevel(id));
  smartRun(rng.int(0, 2 ** 32 - 1), levels, play, {
    ...policy,
    pickNode(run, policyRng) {
      const id = policy.pickNode(run, policyRng);
      const type = id && run.map.nodes[id]?.type;
      if (id && (type === 'fight' || type === 'elite' || type === 'boss')) found.push({ ...structuredClone(run), nodeId: id });
      return id;
    },
  });
  // A few from each run, so the fights are not all alike.
  return rng.shuffle(found).slice(0, 4);
}

function cost(base: RunState, id?: string): number {
  const run = structuredClone(base);
  run.hp = Math.round(run.maxHp * 0.75);
  run.potions = [];
  if (id && isRelic(id)) run.relics.push(id);
  else if (id) run.deck.push({ id }, { id });
  const { state } = startFight(run);
  const stats = smartFight(state, play);
  const total = (pick: (e: (typeof state.enemies)[number]) => number) => state.enemies.reduce((sum, e) => sum + pick(e), 0);
  // Fights start without potions, so any used were made in the fight and cost nothing;
  // any left are worth something later.
  return stats.hpLost - 4 * state.potions.length + (60 * total((e) => Math.max(0, e.hp))) / total((e) => e.maxHp);
}

const end = Date.now() + Number(minutes) * 60_000;
writeFileSync(out, '');
let fight = 0;
while (Date.now() < end) {
  for (const run of moments()) {
    const noBoss = { ...run, relics: run.relics.filter((id) => !BOSS_RELIC_POOL.includes(id)) };
    const lines = [`${seed}.${fight} ${run.act} - ${cost(run)}`, `${seed}.${fight} ${run.act} noBoss ${cost(noBoss)}`];
    for (const id of ids) {
      if (BOSS_RELIC_POOL.includes(id)) {
        if (run.act > 1) lines.push(`${seed}.${fight} ${run.act} ${id} ${cost(noBoss, id)}`);
      } else if (!run.relics.includes(id)) lines.push(`${seed}.${fight} ${run.act} ${id} ${cost(run, id)}`);
    }
    appendFileSync(out, lines.join('\n') + '\n');
    fight++;
    if (Date.now() > end) break;
  }
}
