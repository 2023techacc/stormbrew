import { describe, expect, it } from 'vitest';
import { createCombat } from '../src/core/combat';
import { STARTER_DECK } from '../src/data/cards';
import { WEIGHTS, evaluate } from './helpers/expertplay';
import { lastingValue, score, smartFight } from './helpers/smartplay';

const fight = (seed: number, deck: string[] = []) =>
  createCombat({ seed, deck: [...STARTER_DECK, ...deck], enemies: ['mireWitch'], playerHp: 70, playerMaxHp: 80, startWeather: 'rain' }).state;

describe('the searching player with a lot of Block in Snow', () => {
  it('still finishes the last enemy', () => {
    const s = fight(1);
    s.weather.current = 'snow';
    s.player.block = 500;
    s.cauldron = ['fire', 'fire'];
    const enemy = s.enemies[0];
    if (!enemy) throw new Error('no enemy');
    enemy.hp = 1;
    const won = structuredClone(s);
    won.status = 'won';
    expect(evaluate(won, WEIGHTS)).toBeGreaterThan(evaluate(s, WEIGHTS));
  });
});

describe('computer players with Lasting cards', () => {
  it('still gain by hurting enemies, however many are in play', () => {
    const s = fight(1);
    s.lasting = { openSky: 5, skyHarvest: 5 };
    expect(lastingValue(s, WEIGHTS.enemyHp)).toBeGreaterThan(0);
    const before = [evaluate(s, WEIGHTS), score(s)];
    const enemy = s.enemies[0];
    if (!enemy) throw new Error('no enemy');
    enemy.hp -= 10;
    const after = [evaluate(s, WEIGHTS), score(s)];
    after.forEach((value, i) => expect(value).toBeGreaterThan(before[i] ?? Infinity));
  });

  it("don't drag fights out", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const s = fight(seed, ['openSky', 'openSky', 'openSky', 'skyHarvest', 'skyHarvest', 'skyHarvest']);
      expect(smartFight(s).turns).toBeLessThan(15);
    }
  });
});
