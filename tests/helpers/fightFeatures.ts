import type { RunState } from '../../src/core/run';
import type { CardDef, DeckCard, Effect, ElementId, WeatherId } from '../../src/core/types';
import { ACTS } from '../../src/data/acts';
import { CARDS, getCard } from '../../src/data/cards';
import { DISTILLED_CARDS } from '../../src/data/distilled';
import { activeRules, maxLevel } from '../../src/data/levels';
import { RELICS } from '../../src/data/relics';
import { getSkyCard } from '../../src/data/sky';

/**
 * What the fight model (fightModel.ts) knows about a fight before it starts:
 * the deck, relics, potions, sky, first weather and weather levels, the enemies and the
 * player's HP, as a list of numbers. Training data and predictions both come
 * from here, so they can't drift apart; FEATURE_NAMES is stored with the
 * trained model and checked when it is loaded.
 */
const ELEMENT_IDS: readonly ElementId[] = ['fire', 'water', 'earth', 'air', 'spark', 'frost'];
const WEATHERS = ['clear', 'rain', 'storm', 'heatwave', 'snow'] as const;
const CARD_IDS = [...Object.keys(CARDS), ...Object.keys(DISTILLED_CARDS)];
const TUNABLE_IDS = CARD_IDS.filter((id) => getCard(id).attuned);
const RELIC_IDS = Object.keys(RELICS);
export const ENCOUNTER_KEYS = [...new Set(ACTS.flatMap((a) => Object.values(a.encounters).flatMap((tier: string[][]) => tier.map((e) => e.join('+')))))];
const RULE_IDS = activeRules({ storm: maxLevel('storm'), rain: maxLevel('rain'), heatwave: maxLevel('heatwave'), snow: maxLevel('snow') }).map((r) => r.id);

/** What a card does, in a few numbers, so cards seen rarely can be judged by what they share with others. */
const TRAITS = ['cost', 'damage', 'damageAll', 'block', 'heal', 'draw', 'energy', 'burn', 'weak', 'brew', 'weather', 'lasting', 'other', 'attuned', ...ELEMENT_IDS] as const;
type Trait = (typeof TRAITS)[number];

/** A weather bonus counts for the share of turns it works: every turn on a tuned card. */
function traitsOf(def: CardDef, tuned: boolean): Record<Trait, number> {
  const inWeather = tuned ? 1 : 0.3;
  const traits = Object.fromEntries(TRAITS.map((id) => [id, 0])) as Record<Trait, number>;
  traits.cost = def.cost;
  const add = (e: Effect, share: number) => {
    switch (e.type) {
      case 'damage':
        traits[e.all ? 'damageAll' : 'damage'] += (e.amount / 10) * share;
        break;
      case 'playedDamage':
        traits.damage += ((e.each * 3) / 10) * share;
        break;
      case 'potionDamage':
        traits.damage += ((e.amount + e.each) / 10) * share;
        break;
      case 'block':
        traits.block += (e.amount / 10) * share;
        break;
      case 'heal':
        traits.heal += (e.amount / 5) * share;
        break;
      case 'draw':
      case 'energy':
        traits[e.type] += e.amount * share;
        break;
      case 'applyStatus':
        traits[e.status === 'burn' ? 'burn' : 'weak'] += (e.amount / 2) * share;
        break;
      case 'addElement':
        traits[e.element] += share;
        break;
      case 'brew':
      case 'lasting':
        traits[e.type] += share;
        break;
      case 'if':
        for (const inner of e.effects) add(inner, share * 0.4);
        break;
      case 'setWeather':
        traits.weather += share;
        break;
      default:
        traits.other += share;
    }
  };
  for (const e of def.effects) add(e, 1);
  for (const e of def.attuned?.effects ?? []) add(e, inWeather);
  if (def.attuned?.free) traits.cost -= def.cost * inWeather;
  traits.attuned = def.attuned ? 1 : 0;
  return traits;
}
const traitCache = new Map<string, number[]>();
function cardTraits(id: string, tuned = false): number[] {
  const key = tuned ? `${id}+` : id;
  let traits = traitCache.get(key);
  if (!traits) traitCache.set(key, (traits = Object.values(traitsOf(getCard(id), tuned))));
  return traits;
}

/** Lasting cards that work in one weather, without being Attuned to it. */
const LASTING_WEATHER: Partial<Record<string, WeatherId>> = { thunderhead: 'storm' };
/** The weather a card does more in, if there is one. */
const suitedTo = (id: string): WeatherId | undefined => getCard(id).attuned?.weather ?? LASTING_WEATHER[id];

/** What the cards that build on others build on. */
type Fuel = ElementId | WeatherId | 'brew' | 'change' | 'free';
const BUILDS_ON: Record<string, Fuel> = {
  conductor: 'change',
  steadyHands: 'brew',
  risingTide: 'water',
  noonSun: 'free',
  dazzle: 'free',
  thunderhead: 'storm',
  hearth: 'fire',
};
const fuelCache = new Map<string, ReadonlySet<Fuel>>();
/** What a card is good for: the element it adds, the weather it suits or brings, and so on. */
export function fuelsOf(id: string): ReadonlySet<Fuel> {
  let fuels = fuelCache.get(id);
  if (!fuels) {
    const def = getCard(id);
    const found = new Set<Fuel>();
    const own = suitedTo(id) ?? BUILDS_ON[id];
    if (own) found.add(own);
    for (const e of [...def.effects, ...(def.attuned?.effects ?? [])]) {
      if (e.type === 'addElement') found.add(e.element);
      if (e.type === 'setWeather') found.add(e.weather);
      if (e.type === 'setWeather' || e.type === 'advanceWeather' || e.type === 'swapForecast') found.add('change');
      if (e.type === 'brew' || e.type === 'doubleBrew') found.add('brew');
    }
    if (def.cost === 0 || def.attuned?.free) found.add('free');
    fuelCache.set(id, (fuels = found));
  }
  return fuels;
}

export const FEATURE_NAMES: readonly string[] = [
  'deckSize',
  ...CARD_IDS.map((id) => `card:${id}`),
  ...TRAITS.map((id) => `trait:${id}`),
  ...ELEMENT_IDS.map((id) => `infused:${id}`),
  ...RELIC_IDS.map((id) => `relic:${id}`),
  ...WEATHERS.map((id) => `sky:${id}`),
  'skyTurns',
  ...WEATHERS.map((id) => `first:${id}`),
  'firstSuits',
  ...Object.keys(BUILDS_ON).map((id) => `with:${id}`),
  ...TUNABLE_IDS.map((id) => `tuned:${id}`),
  'potions',
  'hp',
  'maxHp',
  ...RULE_IDS.map((id) => `rule:${id}`),
  ...ENCOUNTER_KEYS.map((id) => `enemies:${id}`),
];
const INDEX = new Map(FEATURE_NAMES.map((name, i) => [name, i]));
const at = (name: string): number => {
  const i = INDEX.get(name);
  if (i === undefined) throw new Error(`No feature ${name}`);
  return i;
};
const TRAITS_AT = at(`trait:${TRAITS[0]}`);
export const HP_AT = at('hp');

export type RunLike = Pick<RunState, 'deck' | 'relics' | 'potions' | 'sky' | 'hp' | 'maxHp' | 'levels'>;

/** A run's features without the enemies, for a fight that starts in this weather: add the enemies with `withEnemies`. */
export function runFeatures(run: RunLike, first: WeatherId): Float64Array {
  const x = new Float64Array(FEATURE_NAMES.length);
  const add = (i: number, amount: number) => {
    x[i] = (x[i] ?? 0) + amount;
  };
  // Shares of the deck, not counts: what matters is how often you draw a card.
  const share = 10 / Math.max(1, run.deck.length);
  add(at('deckSize'), run.deck.length / 10);
  for (const card of run.deck as readonly DeckCard[]) {
    add(at(`card:${card.id}`), share);
    cardTraits(card.id, card.tuned).forEach((value, i) => add(TRAITS_AT + i, value * share));
    if (card.tuned) add(at(`tuned:${card.id}`), share);
    if (card.infusion) add(at(`infused:${card.infusion}`), share);
  }
  for (const id of run.relics) add(at(`relic:${id}`), 1);
  add(at(`first:${first}`), 1);
  // How much of the deck does more in the weather fights start in.
  add(at('firstSuits'), run.deck.filter((card) => card.tuned || suitedTo(card.id) === first).length * share);
  // A card that builds on others is worth more the more of them there are.
  for (const [id, fuel] of Object.entries(BUILDS_ON)) {
    const copies = run.deck.filter((card) => card.id === id).length;
    if (copies) add(at(`with:${id}`), copies * share * run.deck.filter((card) => card.id !== id && fuelsOf(card.id).has(fuel)).length * share);
  }
  for (const id of run.sky) {
    const card = getSkyCard(id);
    add(at(`sky:${card.weather}`), (card.turns / 3) * (5 / run.sky.length));
    add(at('skyTurns'), card.turns / 3 / run.sky.length);
  }
  add(at('potions'), run.potions.length);
  add(HP_AT, run.hp / 40);
  add(at('maxHp'), run.maxHp / 40);
  for (const rule of activeRules(run.levels)) add(at(`rule:${rule.id}`), 1);
  return x;
}

/** The index of the feature that says which enemies the fight is against. */
export function enemiesFeature(enemies: readonly string[]): number {
  return at(`enemies:${enemies.join('+')}`);
}

