import { describe, expect, it } from 'vitest';
import { createCombat, endTurn } from '../src/core/combat';
import { Rng } from '../src/core/rng';
import type { CombatState } from '../src/core/types';
import { cloneCombat } from './helpers/clone';
import { EXPERT, chooseMove, expertTurn, imagine } from './helpers/expertplay';
import { smartFight, smartTurn } from './helpers/smartplay';

const DECK = ['strike', 'strike', 'defend', 'defend', 'gatherEmber', 'gatherDew', 'gatherStone', 'stir', 'scatterClouds', 'summonRain', 'pilfer', 'kindle'];

const fight = (seed: number, enemies = ['cinderImp', 'mireWitch']): CombatState =>
  createCombat({ seed, deck: DECK, enemies, playerHp: 60, playerMaxHp: 80, potions: ['tonic'], rules: { rainHeal: 1 } }).state;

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
