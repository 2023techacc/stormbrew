import { describe, expect, it } from 'vitest';
import { HEALING_PER_FIGHT, createCombat, healingLeft, usePotion } from '../src/core/combat';

describe('healing in a fight', () => {
  it('stops at the limit, however many potions you drink', () => {
    const { state } = createCombat({
      seed: 1,
      deck: ['strike'],
      enemies: ['trainingDummy'],
      playerHp: 40,
      playerMaxHp: 80,
      potions: ['thaw', 'thaw', 'thaw', 'thaw'],
    });
    expect(healingLeft(state)).toBe(HEALING_PER_FIGHT);
    for (let i = 0; i < 2; i++) usePotion(state, 0);
    expect(state.player.hp).toBe(46);
    expect(healingLeft(state)).toBe(HEALING_PER_FIGHT - 6);
    for (let i = 0; i < 2; i++) usePotion(state, 0);
    expect(state.player.hp).toBe(40 + HEALING_PER_FIGHT);
    expect(healingLeft(state)).toBe(0);
  });

  it('healing you had no room for does not count', () => {
    const { state } = createCombat({ seed: 1, deck: ['strike'], enemies: ['trainingDummy'], playerHp: 80, playerMaxHp: 80, potions: ['thaw'] });
    usePotion(state, 0);
    expect(healingLeft(state)).toBe(HEALING_PER_FIGHT);
  });
});
