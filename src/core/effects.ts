import type { Combatant } from './types';

/**
 * Damage is absorbed by Block first; the rest comes off HP. Against an attack that hits Block harder, each Block stops only 1 / `toBlock` damage.
 */
export function dealDamage(target: Combatant, amount: number, toBlock = 1): { blocked: number; hpLost: number } {
  const blocked = Math.min(Math.floor(target.block / toBlock), amount);
  target.block = blocked < amount ? 0 : target.block - blocked * toBlock;
  const hpLost = Math.min(target.hp, amount - blocked);
  target.hp -= hpLost;
  return { blocked, hpLost };
}

export function gainBlock(target: Combatant, amount: number): void {
  target.block += amount;
}
