import { describe, expect, it } from 'vitest';
import { createCombat, endTurn } from '../src/core/combat';
import { Rng } from '../src/core/rng';
import type { CombatState } from '../src/core/types';
import { cloneCombat } from './helpers/clone';
import { EXPERT, chooseMove, expertTurn, imagine } from './helpers/expertplay';
import { FightModel } from './helpers/fightModel';
import trained from './helpers/fightModel.json';
import { trainedPolicy } from './helpers/plannedRun';
import { smartFight, smartRun, smartTurn } from './helpers/smartplay';
import { createRun } from '../src/core/run';
import { ACTS } from '../src/data/acts';

const DECK = ['strike', 'strike', 'defend', 'defend', 'gatherEmber', 'gatherDew', 'gatherStone', 'stir', 'scatterClouds', 'summonRain', 'pilfer', 'kindle'];

const fight = (seed: number, enemies = ['cinderImp', 'mireWitch']): CombatState =>
  createCombat({ seed, deck: DECK, enemies, playerHp: 60, playerMaxHp: 80, potions: ['tonic'], rules: { enemyHeal: 1 } }).state;

describe('copying a fight', () => {
  it('gives the same as structuredClone, and playing the copy leaves the original alone', () => {
    const s = fight(3);
    s.lasting = { conductor: 1 };
    for (let turn = 0; turn < 4 && s.status === 'playing'; turn++) {
      const before = structuredClone(s);
      const copy = cloneCombat(s);
      expect(copy).toEqual(before);
      smartTurn(copy);
      endTurn(copy);
      expect(s).toEqual(before);
      smartTurn(s);
      endTurn(s);
    }
  });
});

describe('the expert player', () => {
  it('imagines what is hidden and keeps what it can see', () => {
    const s = fight(5);
    const c = imagine(s, new Rng(1));
    const ids = (cards: { uid: number }[]) => cards.map((card) => card.uid).sort((a, b) => a - b);
    expect(c.hand).toEqual(s.hand);
    expect(ids(c.drawPile)).toEqual(ids(s.drawPile));
    expect(c.weather.forecast[0]).toBe(s.weather.forecast[0]);
    expect(c.weather.forecast).toHaveLength(s.weather.forecast.length);
    expect([...c.weather.forecast, ...c.weather.skyPile].sort()).toEqual([...s.weather.forecast, ...s.weather.skyPile].sort());
  });

  it('never uses the real order of hidden things', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const s = fight(seed);
      const hidden = cloneCombat(s);
      hidden.drawPile.reverse();
      hidden.weather.skyPile.reverse();
      hidden.rngState = 12345;
      expect(chooseMove(hidden, EXPERT, new Rng(9))).toEqual(chooseMove(s, EXPERT, new Rng(9)));
    }
  });

  it('loses less HP than the heuristic player in the same fights', () => {
    const lost = (play: typeof smartTurn) =>
      Array.from({ length: 16 }, (_, i) => smartFight(fight(100 + i), play).hpLost).reduce((a, b) => a + b, 0);
    expect(lost(expertTurn())).toBeLessThan(lost(smartTurn));
  }, 60_000);
});

describe('the fight model', () => {
  const model = new FightModel(trained);
  const total = (run: Parameters<FightModel['guess']>[0], tier: string[][], hp = 60) =>
    model.guess(run, 'clear', tier, [hp]).flat().reduce((sum, g) => sum + g.hpLost + 100 * g.risk, 0) / tier.length;

  it('knows every encounter, and that bosses are worse than ordinary fights', () => {
    const run = createRun(1);
    for (const { encounters } of ACTS) {
      expect(total(run, encounters.boss)).toBeGreaterThan(total(run, encounters.easy));
    }
  });

  it('knows that weather levels and low HP make fights worse', () => {
    const { hard, boss } = ACTS[0]?.encounters ?? { hard: [], boss: [] };
    const run = createRun(1);
    expect(total(createRun(1, { storm: 8, rain: 5, heatwave: 5, snow: 5 }), hard)).toBeGreaterThan(total(run, hard));
    expect(total(run, boss, 15)).toBeGreaterThan(total(run, boss, 70));
  });

  it('refuses a model trained on other content', () => {
    expect(() => new FightModel({ ...trained, names: trained.names.slice(1) })).toThrow('train it again');
  });

  it('makes choices that win more, even without the expert in fights', () => {
    // Without levels both win nearly every run. The heuristic one is quick, so its win rate (about 1 in 10) comes from many runs.
    const levels = { storm: 5, rain: 5, heatwave: 5, snow: 5 };
    const winRate = (runs: number, planned: boolean) => {
      const policy = planned ? trainedPolicy() : undefined;
      return Array.from({ length: runs }, (_, i) => smartRun(300 + i, levels, smartTurn, policy).stats.won).filter(Boolean).length / runs;
    };
    expect(winRate(12, true)).toBeGreaterThan(winRate(200, false));
  }, 240_000);
});
