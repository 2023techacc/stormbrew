import type { CombatState, EnemyState } from '../../src/core/types';

const cloneEnemy = (e: EnemyState): EnemyState => ({ ...e, statuses: { ...e.statuses }, cauldron: e.cauldron.slice() });

/**
 * A copy of a fight for trying things out: the computer players make hundreds
 * a turn, and this is many times faster than structuredClone. Cards are shared,
 * since nothing changes a card during a fight. A test compares it with
 * structuredClone, so a new part of the state can't be forgotten.
 */
export function cloneCombat(s: CombatState): CombatState {
  return {
    ...s,
    player: { ...s.player, statuses: { ...s.player.statuses } },
    enemies: s.enemies.map(cloneEnemy),
    drawPile: s.drawPile.slice(),
    hand: s.hand.slice(),
    discardPile: s.discardPile.slice(),
    weather: { ...s.weather, forecast: s.weather.forecast.slice(), skyPile: s.weather.skyPile.slice(), skyDeck: s.weather.skyDeck.slice() },
    cauldron: s.cauldron.slice(),
    potions: s.potions.slice(),
    brewed: s.brewed.slice(),
    lasting: { ...s.lasting },
  };
}
