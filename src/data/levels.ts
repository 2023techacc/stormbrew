/**
 * Weather levels: harder climbs for players who have already won. Each weather
 * has its own ladder, and a run can use any mix of them (Storm 3 with Snow 1).
 * A level keeps every rule of the levels below it and adds one more. Winning on
 * a ladder's highest open level opens its next (see core/records.ts).
 *
 * The rules that wear you down the most wait for Act 2 (see startFight in
 * core/run.ts) or for elites and bosses, so that ladders can be combined.
 *
 * Rules hold in every weather: rules for one weather only said to stay out of
 * it (PLAN §12.35). Several come round every few turns, so you can see them
 * coming and play around them.
 *
 * No two rules change the same number, on any ladder, so every mix works: Storm
 * is about the enemies' strength and your recovery, Rain about supplies, the
 * Heatwave about your body, Snow about your cards. A rule's numbers live here
 * only; its text is the message `level.rule.<id>`, which takes them as `{n}`.
 */
export const LADDER_IDS = ['storm', 'rain', 'heatwave', 'snow'] as const;
export type LadderId = (typeof LADDER_IDS)[number];

/** The level chosen on each ladder; 0 is none of its rules. */
export type Levels = Record<LadderId, number>;

export const NO_LEVELS: Readonly<Levels> = { storm: 0, rain: 0, heatwave: 0, snow: 0 };

/** The rules each ladder adds, lowest level first. */
export const LADDERS = {
  storm: [
    /** Elites have this % more HP. */
    { id: 'eliteHp', amount: 15 },
    /** You start with this much less gold. */
    { id: 'startGold', amount: 30 },
    /** Normal enemies have this % more HP. */
    { id: 'enemyHp', amount: 15 },
    /** Resting heals this % of max HP. */
    { id: 'restHeal', amount: 25 },
    /** Shops charge this % more. */
    { id: 'shopPrices', amount: 20 },
    /** Bosses have this % more HP. */
    { id: 'bossHp', amount: 10 },
    /** From Act 2, every enemy hit deals this much more damage (in Act 1 it ended too many runs early). */
    { id: 'enemyDamage', amount: 1 },
    /** Between acts you recover this % of your missing HP. */
    { id: 'actHeal', amount: 70 },
    /** Brews and potions heal at most this much HP in a fight. */
    { id: 'healCap', amount: 5 },
    /** Each attack from an elite or boss (however many hits) costs you at least this much HP, whatever your Block. */
    { id: 'chip', amount: 1 },
  ],
  rain: [
    /** Fights give this % less gold. */
    { id: 'fightGold', amount: 35 },
    /** Fights drop potions this % less often. */
    { id: 'potionDrops', amount: 75 },
    /** You catch no element from the sky on the first turn of a fight. */
    { id: 'firstCatch', amount: 1 },
    /** Burn on enemies goes down by this much more each turn. */
    { id: 'burnFades', amount: 1 },
    /** Enemies recover this much HP at the start of each of your turns. */
    { id: 'enemyHeal', amount: 1 },
    /** Shops sell this many fewer relics. */
    { id: 'shopRelics', amount: 1 },
    /** Beating an act's boss washes away your gold and potions (what the boss gives you, you keep). */
    { id: 'bossFlood', amount: 1 },
    /** Your potion belt holds this many fewer potions. */
    { id: 'beltSlots', amount: 1 },
    /** From Act 2, your brews hit for this much less. Potions and Flask cards aren't watered down. */
    { id: 'brewDamage', amount: 5 },
    /** You get this many fewer distills in each act. */
    { id: 'distills', amount: 1 },
  ],
  heatwave: [
    /** You have this much less max HP. */
    { id: 'maxHp', amount: 5 },
    /** You start the run missing this much HP. */
    { id: 'startHp', amount: 10 },
    /** The first Block a card, brew or potion gives you each turn is this much less. */
    { id: 'firstBlock', amount: 1 },
    /** You start each fight with this much Burn. */
    { id: 'startBurn', amount: 1 },
    /** You have this much less energy on the first turn of each fight. */
    { id: 'firstEnergy', amount: 1 },
    /** You start each fight with this much Weak. */
    { id: 'startWeak', amount: 1 },
    /** Beating an act's boss costs you this much max HP. */
    { id: 'actMaxHp', amount: 4 },
    /** Enemies give you this much more Burn or Weak each time. */
    { id: 'statusExtra', amount: 1 },
    /** You lose this much HP as each fight starts (never your last). */
    { id: 'fightHp', amount: 1 },
    /** You have this much less max HP, on top of the first rule. */
    { id: 'frail', amount: 5 },
  ],
  snow: [
    /** Enemies start each fight with this much Block. */
    { id: 'startBlock', amount: 5 },
    /** Card rewards are rare this % less often. */
    { id: 'rareCards', amount: 50 },
    /** You can play at most this many cards a turn. */
    { id: 'maxPlays', amount: 5 },
    /** You draw this many fewer cards on the first turn of each fight. */
    { id: 'firstDraw', amount: 1 },
    /** Card rewards offer this many fewer cards. */
    { id: 'rewardCards', amount: 1 },
    /** Elites and bosses start with this much more Block. */
    { id: 'bossBlock', amount: 10 },
    /** Each fight, this many Slush cards (which do nothing, and leave the fight when played) are shuffled into your deck. */
    { id: 'slush', amount: 1 },
    /** From Act 2, enemies gain this much Block at the start of each of your turns. */
    { id: 'enemyGuard', amount: 1 },
    /** Your starting deck has this many more Strikes. */
    { id: 'startStrikes', amount: 1 },
    /** Each fight, this many more Slush cards are shuffled into your deck. */
    { id: 'moreSlush', amount: 1 },
  ],
} as const satisfies Record<LadderId, readonly { id: string; amount: number }[]>;

export type LevelRuleId = (typeof LADDERS)[LadderId][number]['id'];

export interface LevelRule {
  id: LevelRuleId;
  amount: number;
}

export function maxLevel(ladder: LadderId): number {
  return LADDERS[ladder].length;
}

/** The rules in force at these levels, ladder by ladder. */
export function activeRules(levels: Readonly<Levels>): (LevelRule & { ladder: LadderId })[] {
  return LADDER_IDS.flatMap((ladder) => LADDERS[ladder].slice(0, levels[ladder]).map((rule) => ({ ...rule, ladder })));
}

/** A rule's amount if it applies at these levels, otherwise undefined. */
export function levelRule(levels: Readonly<Levels>, id: LevelRuleId): number | undefined {
  return activeRules(levels).find((rule) => rule.id === id)?.amount;
}

/** Whether every ladder has a level that exists. */
export function validLevels(levels: Readonly<Levels>): boolean {
  return LADDER_IDS.every((id) => Number.isInteger(levels[id]) && levels[id] >= 0 && levels[id] <= maxLevel(id));
}

/** The rules that work during a fight; the others change the run around it. */
export const COMBAT_RULES = [
  'healCap', 'chip', 'firstCatch', 'burnFades', 'enemyHeal', 'beltSlots', 'brewDamage',
  'firstBlock', 'startBurn', 'startWeak', 'firstEnergy', 'statusExtra', 'fightHp',
  'startBlock', 'bossBlock', 'maxPlays', 'firstDraw', 'slush', 'moreSlush', 'enemyGuard',
] as const satisfies readonly LevelRuleId[];
