/**
 * Storm levels: a harder climb for players who have already won. Each level
 * keeps every rule of the levels below it and adds one more. Winning on the
 * highest level you have unlocked opens the next (see core/records.ts).
 * The rules' texts are messages (`storm.rule.<id>`); a rule's numbers live here
 * only, so the texts take them as parameters.
 */
export type StormRuleId =
  | 'eliteHp'
  | 'startGold'
  | 'enemyHp'
  | 'restHeal'
  | 'shopPrices'
  | 'bossHp'
  | 'enemyDamage'
  | 'actHeal';

export interface StormRule {
  id: StormRuleId;
  /** What the rule changes: a percentage, or a plain amount (see the comments below). */
  amount: number;
}

/** The rule each level adds: STORM_RULES[0] is what level 1 adds, and so on. */
export const STORM_RULES: readonly StormRule[] = [
  /** Elites have this % more HP. */
  { id: 'eliteHp', amount: 15 },
  /** You start with this much less gold. */
  { id: 'startGold', amount: 30 },
  /** Normal enemies have this % more HP. */
  { id: 'enemyHp', amount: 10 },
  /** Resting heals this % of max HP. */
  { id: 'restHeal', amount: 20 },
  /** Shops charge this % more. */
  { id: 'shopPrices', amount: 20 },
  /** Bosses have this % more HP. */
  { id: 'bossHp', amount: 10 },
  /** From Act 2, every enemy hit deals this much more damage (in Act 1 it ended too many runs early). */
  { id: 'enemyDamage', amount: 1 },
  /** Between acts you recover this % of your missing HP. */
  { id: 'actHeal', amount: 50 },
];

export const MAX_STORM_LEVEL = STORM_RULES.length;

/** A rule's amount if it applies at this level, otherwise undefined. */
export function stormRule(level: number, id: StormRuleId): number | undefined {
  return STORM_RULES.slice(0, level).find((rule) => rule.id === id)?.amount;
}
