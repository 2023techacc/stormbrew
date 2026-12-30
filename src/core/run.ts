import { LAST_ACT, getAct } from '../data/acts';
import { RARE_POOL, REWARD_POOL, STARTER_DECK, getCard } from '../data/cards';
import { distilledRecipe, essenceId, flaskId } from '../data/distilled';
import { EVENT_IDS, eventInAct } from '../data/events';
import { RECIPES } from '../data/recipes';
import { BOSS_RELIC_POOL, RELIC_POOL, STARTING_RELICS, getRelic } from '../data/relics';
import { SKY_POOL, STARTING_SKY, getSkyCard } from '../data/sky';
import { COMBAT_RULES, NO_LEVELS, levelRule, validLevels, type Levels } from '../data/levels';
import { t } from '../i18n';
import { WEATHER_IDS } from './weather';
import { BASE_ELEMENTS, createCombat, potionCapacity } from './combat';
import { MAP_FLOORS, generateMap, reachableNodes, type MapNode, type MapState } from './map';
import { Rng } from './rng';
import type { CombatEvent, CombatState, DeckCard, ElementId, RecipeDef, WeatherId } from './types';

export const PLAYER_MAX_HP = 80;
export const STARTING_GOLD = 50;
/** Floors (from 0) that use easy encounters before normal fights get harder. */
export const EASY_FLOORS = 3;
export const REWARD_CHOICES = 3;
/**
 * Distilling: after a won fight you can turn a recipe brewed in it into a card
 * instead of taking a card reward. Each time uses up a distill; every act and
 * every elite brings more, and you can save up a few.
 */
export const DISTILLS_PER_ACT = 2;
export const DISTILLS_PER_ELITE = 1;
export const MAX_DISTILLS = 3;
/** How many distilled cards there are to choose from. */
export const DISTILL_CHOICES = 2;
/**
 * The chance that a random card reward is rare, in Acts 1, 2 and 3. Elites
 * give better odds, and after an act's boss every card offered is rare.
 */
export const RARE_CHANCE = { fight: [0.08, 0.14, 0.2], elite: [0.25, 0.3, 0.35] } as const;
/** Resting heals this fraction of max HP. */
export const REST_HEAL = 0.3;
export const HEALING_HERB_HEAL = 6;
export const LUCKY_COIN_GOLD = 10;
export const HEARTY_STEW_MAX_HP = 10;
/** With the Golden Scale, shops charge this much of their price. */
export const GOLDEN_SCALE_PRICE = 0.8;
export const GOLD_REWARD = { fight: [12, 18], elite: [28, 35], boss: [60, 75] } as const;
/** Fights in later acts give this much more gold per act (elites twice as much). */
export const ACT_GOLD_BONUS = 4;
/** Boss relics offered to choose from after an act's boss. */
export const BOSS_RELIC_CHOICES = 3;
/** Shops sell two common cards and one rare card. */
export const SHOP_PRICES = {
  card: [40, 55],
  rare: [70, 85],
  relic: [110, 140],
  potion: [30, 45],
  sky: [35, 50],
  removal: 60,
} as const;
/** The sky deck can't be charted below this many cards. */
export const MIN_SKY = 2;
/** Chance that a won fight also drops a potion. */
export const POTION_DROP_CHANCE = 0.3;
/**
 * The act a recipe starts to drop and be sold as a potion in: brews of two
 * base elements from Act 1, brews with Spark or Frost from Act 2, and
 * three-element brews in Act 3.
 */
function potionAct(recipe: RecipeDef): number {
  if (recipe.elements.length >= 3) return 3;
  return recipe.elements.every((e) => BASE_ELEMENTS.includes(e)) ? 1 : 2;
}

/** Potions that can drop, be sold or be found in this act. */
export function potionPool(act: number): string[] {
  return RECIPES.filter((r) => potionAct(r) <= act).map((r) => r.id);
}

/** Act 1's potions: the two-base-element recipes. */
export const POTION_POOL = potionPool(1);
export const INFUSE_ELEMENTS: readonly ElementId[] = ['fire', 'water', 'earth', 'air'];

export type RunStatus = 'playing' | 'won' | 'lost';

/** What kind of fight a card reward comes from. */
export type RewardTier = 'fight' | 'elite' | 'boss';

export interface ShopItem {
  id: string;
  price: number;
  sold: boolean;
}

/** The event the player is at, and the choice it is waiting on. */
export interface EventState {
  id: string;
  /** An option that needs a card or weather card picked before it happens. */
  pending?: string;
  /** The weather cards offered by the pending option, once rolled. */
  skyChoices?: string[];
  /** The cards offered by the pending option (rare cards to choose from), once rolled. */
  cardChoices?: string[];
  /** The event started a fight (with an elite's rewards). */
  fight?: boolean;
}

export interface ShopState {
  cards: ShopItem[];
  relics: ShopItem[];
  potions: ShopItem[];
  sky: ShopItem[];
  removalPrice: number;
  removalUsed: boolean;
}

/** How many weathers there are to choose from for a fight's first one. */
const WEATHER_CHOICES = 2;

/**
 * A run through three acts: in each, pick a path up the map to the boss. HP,
 * gold, the deck and relics carry over. Plain data so it can be saved as JSON.
 */
export interface RunState {
  rngState: number;
  /** How hard the climb is: the level chosen for each weather (see data/levels.ts). */
  levels: Levels;
  /** The act being played: 1, 2 or 3 (see data/acts.ts). */
  act: number;
  hp: number;
  maxHp: number;
  gold: number;
  deck: DeckCard[];
  relics: string[];
  /** Bottled brews (recipe ids), up to the belt's capacity (see beltSize). */
  potions: string[];
  /** The sky deck: weather cards the forecast is drawn from in every fight. */
  sky: string[];
  /** The weathers to choose from for the next fight's first one (see rollWeathers). */
  weatherChoices: WeatherId[];
  /** The weather the last fight started in: the next choices leave it out. */
  lastWeather?: WeatherId;
  map: MapState;
  /** The node the player is on, or null before the first move. */
  nodeId: string | null;
  /** Nodes visited so far, in order (the path taken). */
  visited: string[];
  fightsWon: number;
  status: RunStatus;
  /** The stock of the shop the player is in. */
  shop?: ShopState;
  /** The event the player is at. */
  event?: EventState;
  /** How many more times the player can distill (see DISTILLS_PER_ACT). */
  distills: number;
  /** Events seen this run; they don't repeat until every event has been seen. */
  seenEvents: string[];
}

export interface FightRewards {
  gold: number;
  healed: number;
  relic?: string;
  /** A potion found after the fight (already added if there was room). */
  potion?: string;
  cardChoices: string[];
  /** Distilled cards that can be taken instead, for one of the run's distills. */
  distillChoices?: string[];
  /** After an act's boss: the boss relics to choose one from. */
  bossRelics?: string[];
  /** What a weather level washed away after an act's boss. */
  washed?: { gold: number; potions: number };
}

/**
 * Where the player is in the run, so a saved run can resume on the same screen.
 * During a fight the fight itself is saved separately.
 */
export type RunScreen =
  | { name: 'map' }
  /** Choosing the weather the fight at this spot starts in. */
  | { name: 'weather' }
  | { name: 'combat'; label: string }
  | { name: 'reward'; rewards: FightRewards }
  /** Choosing a boss relic, before the rest of an act boss's rewards. */
  | { name: 'bossRelic'; rewards: FightRewards }
  | { name: 'rest'; step: 'choose' | 'pickCard' | 'pickElement' | 'pickTuned'; deckIndex?: number }
  | { name: 'shop'; removing: boolean }
  | { name: 'event'; step: 'choose' | 'pickCard' | 'pickSky' | 'pickReward' }
  | { name: 'over' };

export function createRun(seed: number, levels: Readonly<Levels> = NO_LEVELS): RunState {
  if (!validLevels(levels)) throw new Error(`Unknown levels: ${JSON.stringify(levels)}`);
  const maxHp = PLAYER_MAX_HP - (levelRule(levels, 'maxHp') ?? 0) - (levelRule(levels, 'frail') ?? 0);
  const rng = new Rng(seed);
  const map = generateMap(rng);
  const run: RunState = {
    rngState: rng.getState(),
    levels: { ...levels },
    act: 1,
    hp: maxHp - (levelRule(levels, 'startHp') ?? 0),
    maxHp,
    gold: STARTING_GOLD - (levelRule(levels, 'startGold') ?? 0),
    deck: [...STARTER_DECK, ...Array.from({ length: levelRule(levels, 'startStrikes') ?? 0 }, () => 'strike')].map((id) => ({ id })),
    relics: [...STARTING_RELICS],
    potions: [],
    sky: [...STARTING_SKY],
    weatherChoices: [],
    map,
    nodeId: null,
    visited: [],
    fightsWon: 0,
    status: 'playing',
    distills: distillsPerAct(levels),
    seenEvents: [],
  };
  rollWeathers(run);
  return run;
}

/**
 * Draws the weathers the next fight can start in: two different ones, neither the last fight's. The
 * Cloud Seed offers one more, and the Thunder Drum always has a Storm among them.
 */
export function rollWeathers(run: RunState): void {
  const count = run.relics.includes('cloudSeed') ? WEATHER_CHOICES + 1 : WEATHER_CHOICES;
  const pool = withRng(run, (rng) => rng.shuffle(WEATHER_IDS.filter((id) => id !== run.lastWeather)));
  if (run.relics.includes('thunderDrum')) pool.sort((a, b) => Number(b === 'storm') - Number(a === 'storm'));
  if (run.relics.includes('thunderDrum') && !pool.includes('storm')) pool.unshift('storm');
  const chosen = pool.slice(0, count);
  run.weatherChoices = WEATHER_IDS.filter((id) => chosen.includes(id));
}

export function currentNode(run: RunState): MapNode | undefined {
  return run.nodeId === null ? undefined : run.map.nodes[run.nodeId];
}

/** A node's floor counted from the start of the run (Act 2 continues where Act 1's boss was). */
export function runFloor(run: RunState, node: MapNode | undefined = currentNode(run)): number {
  return (run.act - 1) * (MAP_FLOORS + 1) + (node ? node.floor : 0) + 1;
}

export function availableNodes(run: RunState): MapNode[] {
  return run.status === 'playing' ? reachableNodes(run.map, run.nodeId) : [];
}

/** Moves to a reachable node. Entering a shop stocks it; entering an event picks one. */
export function enterNode(run: RunState, id: string): MapNode {
  const node = availableNodes(run).find((n) => n.id === id);
  if (!node) throw new Error(`Node ${id} is not reachable`);
  run.nodeId = id;
  run.visited.push(id);
  delete run.shop;
  delete run.event;
  if (node.type === 'shop') run.shop = createShop(run);
  if (node.type === 'event') run.event = { id: pickEvent(run) };
  return node;
}

/**
 * A random event for this act, not seen yet this run (once all of this act's
 * events have been seen, any of them again).
 */
function pickEvent(run: RunState): string {
  const pool = EVENT_IDS.filter((id) => eventInAct(id, run.act));
  const unseen = pool.filter((id) => !run.seenEvents.includes(id));
  if (unseen.length === 0) run.seenEvents = run.seenEvents.filter((id) => !pool.includes(id));
  const id = withRng(run, (rng) => rng.pick(unseen.length ? unseen : pool));
  run.seenEvents.push(id);
  return id;
}

/** Whether the current fight gives an elite's rewards (an elite, or an event's elite fight). */
function isEliteFight(run: RunState, node: MapNode | undefined): boolean {
  return node?.type === 'elite' || (node?.type === 'event' && run.event?.fight === true);
}

/** Starts the fight at the current node (fight, elite, boss, or an event's fight) in one of the weathers on offer. */
export function startFight(run: RunState, weather: WeatherId | undefined = run.weatherChoices[0]): { state: CombatState; events: CombatEvent[] } {
  const node = currentNode(run);
  const fightNode = node?.type === 'fight' || node?.type === 'elite' || node?.type === 'boss';
  if (!node || (!fightNode && !isEliteFight(run, node))) throw new Error('Not at a fight');
  if (!weather || !run.weatherChoices.includes(weather)) throw new Error(`${weather} is not on offer`);
  run.lastWeather = weather;
  const encounters = getAct(run.act).encounters;
  const tier =
    node.type === 'boss'
      ? encounters.boss
      : isEliteFight(run, node)
        ? encounters.elite
        : node.floor < EASY_FLOORS
          ? encounters.easy
          : encounters.hard;
  const { enemies, seed } = withRng(run, (rng) => ({ enemies: rng.pick(tier), seed: rng.int(0, 2 ** 32 - 1) }));
  return createCombat({
    seed,
    deck: run.deck,
    enemies,
    startWeather: weather,
    enemyHpBonus: levelRule(run.levels, node.type === 'boss' ? 'bossHp' : isEliteFight(run, node) ? 'eliteHp' : 'enemyHp'),
    enemyDamageBonus:
      (run.act >= 2 ? (levelRule(run.levels, 'enemyDamage') ?? 0) : 0) +
      (node.type === 'boss' || isEliteFight(run, node) ? (levelRule(run.levels, 'eliteDamage') ?? 0) : 0),
    rules: {
      ...Object.fromEntries(COMBAT_RULES.map((id) => [id, levelRule(run.levels, id)])),
      chip: node.type === 'boss' || isEliteFight(run, node) ? levelRule(run.levels, 'chip') : undefined,
      bossBlock: node.type === 'boss' || isEliteFight(run, node) ? levelRule(run.levels, 'bossBlock') : undefined,
      enemyGuard: run.act >= 2 ? levelRule(run.levels, 'enemyGuard') : undefined,
      brewDamage: run.act >= 2 ? levelRule(run.levels, 'brewDamage') : undefined,
    },
    playerHp: run.hp,
    playerMaxHp: run.maxHp,
    relics: run.relics,
    potions: run.potions,
    sky: run.sky,
  });
}

/**
 * Records a finished fight and gives its rewards: gold (and a relic from elites)
 * right away, plus card choices for the player to pick from. An act's boss also
 * offers boss relics to choose from; beating the last act's boss wins the run.
 * Losing ends it.
 */
export function finishFight(
  run: RunState,
  combat: CombatState,
  /** `distill: false` offers nothing to distill (used to measure what Distilling changes). */
  options: { distill?: boolean } = {},
): FightRewards {
  const none: FightRewards = { gold: 0, healed: 0, cardChoices: [] };
  if (combat.status !== 'won') {
    run.hp = 0;
    run.status = 'lost';
    return none;
  }
  run.fightsWon += 1;
  run.hp = combat.player.hp;
  run.potions = [...combat.potions];
  const node = currentNode(run);
  const boss = node?.type === 'boss';
  if (boss && run.act >= LAST_ACT) {
    run.status = 'won';
    return none;
  }
  rollWeathers(run);

  const elite = isEliteFight(run, node);
  delete run.event;
  // Before the rewards: you had no chance to spend those yet.
  const washed =
    boss && levelRule(run.levels, 'bossFlood') ? { gold: run.gold, potions: run.potions.length } : undefined;
  if (washed) {
    run.gold = 0;
    run.potions = [];
  }
  if (boss) {
    run.maxHp -= levelRule(run.levels, 'actMaxHp') ?? 0;
    run.hp = Math.min(run.hp, run.maxHp);
  }
  const healed = run.relics.includes('healingHerb') ? heal(run, HEALING_HERB_HEAL) : 0;
  const [min, max] = boss ? GOLD_REWARD.boss : elite ? GOLD_REWARD.elite : GOLD_REWARD.fight;
  const bonus = boss ? 0 : (run.act - 1) * ACT_GOLD_BONUS * (elite ? 2 : 1);
  const fullGold =
    withRng(run, (rng) => rng.int(min, max)) + bonus + (run.relics.includes('luckyCoin') ? LUCKY_COIN_GOLD : 0);
  const gold = lessPercent(fullGold, levelRule(run.levels, 'fightGold'), Math.round);
  run.gold += gold;

  const brewed = options.distill === false ? [] : combat.brewed;
  const tier: RewardTier = boss ? 'boss' : elite ? 'elite' : 'fight';
  if (elite) addDistills(run, DISTILLS_PER_ELITE);
  const rewards: FightRewards = {
    gold,
    healed,
    cardChoices: rewardChoices(run, tier),
    distillChoices: distillChoices(run, brewed),
  };
  if (boss) {
    rewards.bossRelics = bossRelicChoices(run);
    if (washed && (washed.gold || washed.potions)) rewards.washed = washed;
    return rewards;
  }
  const potionChance = lessPercent(POTION_DROP_CHANCE, levelRule(run.levels, 'potionDrops'));
  const potion = withRng(run, (rng) => (rng.next() < potionChance ? rng.pick(potionPool(run.act)) : undefined));
  if (potion && run.potions.length < beltSize(run)) {
    run.potions.push(potion);
    rewards.potion = potion;
  }
  if (elite) {
    const relic = randomRelic(run);
    if (relic) {
      gainRelic(run, relic);
      rewards.relic = relic;
    }
  }
  return rewards;
}

/**
 * The cards to choose from after a victory: random ones, each rare now and then
 * (RARE_CHANCE). After an act's boss, all of them are rare.
 */
export function rewardChoices(run: RunState, tier: RewardTier = 'fight'): string[] {
  const choices = REWARD_CHOICES - (levelRule(run.levels, 'rewardCards') ?? 0);
  return withRng(run, (rng) => {
    if (tier === 'boss') return rng.shuffle(RARE_POOL).slice(0, choices);
    const chances = RARE_CHANCE[tier];
    const chance = lessPercent(chances[Math.min(run.act, chances.length) - 1] ?? 0, levelRule(run.levels, 'rareCards'));
    const commons = rng.shuffle(REWARD_POOL);
    const rares = rng.shuffle(RARE_POOL);
    return Array.from({ length: choices }, () => (rng.next() < chance && rares.length ? rares.pop() : commons.pop())).filter(
      (id): id is string => id !== undefined,
    );
  });
}

/**
 * The distilled cards to choose from after a victory: some of the recipes
 * brewed in the fight, each as a Flask or an Essence at random. Seeing only a
 * few keeps one best brew from ending up in every deck, and a recipe already
 * distilled into the deck isn't offered again.
 */
export function distillChoices(run: RunState, brewed: readonly string[]): string[] {
  const owned = new Set(run.deck.flatMap((c) => distilledRecipe(c.id) ?? []));
  return withRng(run, (rng) =>
    rng
      .shuffle(brewed.filter((id) => !owned.has(id)))
      .slice(0, DISTILL_CHOICES)
      .map((id) => (rng.next() < 0.5 ? flaskId(id) : essenceId(id))),
  );
}

/** The boss relics offered after an act's boss: a few the player doesn't have. */
export function bossRelicChoices(run: RunState): string[] {
  const options = BOSS_RELIC_POOL.filter((id) => !run.relics.includes(id));
  return withRng(run, (rng) => rng.shuffle(options).slice(0, BOSS_RELIC_CHOICES));
}

/** Takes one of the offered boss relics. */
export function takeBossRelic(run: RunState, rewards: FightRewards, id: string): void {
  if (!rewards.bossRelics?.includes(id)) throw new Error(`Boss relic ${id} was not offered`);
  gainRelic(run, id);
  rewards.relic = id;
  delete rewards.bossRelics;
}

/**
 * After an act's boss: on to the next act's map. You rest before the climb and
 * heal fully (only part of the way on Storm's highest level). Returns how much was healed.
 */
export function startNextAct(run: RunState): number {
  if (run.act >= LAST_ACT) throw new Error('There is no act after the last one');
  run.act += 1;
  addDistills(run, distillsPerAct(run.levels));
  run.map = withRng(run, (rng) => generateMap(rng));
  run.nodeId = null;
  run.visited = [];
  delete run.shop;
  delete run.event;
  const missing = run.maxHp - run.hp;
  return heal(run, Math.ceil((missing * (levelRule(run.levels, 'actHeal') ?? 100)) / 100));
}

/** How many times you can distill in each act. */
function distillsPerAct(levels: Readonly<Levels>): number {
  return DISTILLS_PER_ACT - (levelRule(levels, 'distills') ?? 0);
}

function addDistills(run: RunState, amount: number): void {
  run.distills = Math.min(MAX_DISTILLS, run.distills + amount);
}

/** Takes one of the offered distilled cards, for one distill. */
export function distill(run: RunState, rewards: FightRewards, cardId: string): void {
  if (!rewards.distillChoices?.includes(cardId)) throw new Error(`${cardId} was not offered`);
  if (run.distills <= 0) throw new Error('No distills left');
  run.distills -= 1;
  addCardToDeck(run, cardId);
}

export function addCardToDeck(run: RunState, cardId: string): void {
  getCard(cardId); // throws on unknown ids
  run.deck.push({ id: cardId });
}

/** How many potions the run can carry. */
export function beltSize(run: Pick<RunState, 'relics' | 'levels'>): number {
  return potionCapacity(run.relics, levelRule(run.levels, 'beltSlots'));
}

// ---------- Rest sites ----------

export function restHealAmount(run: RunState): number {
  const percent = levelRule(run.levels, 'restHeal') ?? REST_HEAL * 100;
  return Math.min(Math.ceil((run.maxHp * percent) / 100), run.maxHp - run.hp);
}

export function rest(run: RunState): number {
  return heal(run, restHealAmount(run));
}

/** Infusing permanently adds an element to a card: playing it also adds that element. */
export function canInfuse(card: DeckCard): boolean {
  return card.infusion === undefined;
}

/** Infuses a card. Rest sites offer the base elements; events can offer others. */
export function infuseCard(
  run: RunState,
  deckIndex: number,
  element: ElementId,
  allowed: readonly ElementId[] = INFUSE_ELEMENTS,
): void {
  const card = run.deck[deckIndex];
  if (!card || !canInfuse(card)) throw new Error('That card cannot be infused');
  if (!allowed.includes(element)) throw new Error(`Cannot infuse ${element}`);
  card.infusion = element;
}

/** Whether a rest site can tune this card: it needs an Attuned bonus. */
export function canTune(card: DeckCard): boolean {
  return getCard(card.id).attuned !== undefined && !card.tuned;
}

/** Tuning a card makes its Attuned bonus work in every weather. */
export function tuneCard(run: RunState, deckIndex: number): void {
  const card = run.deck[deckIndex];
  if (!card || !canTune(card)) throw new Error('That card cannot be tuned');
  card.tuned = true;
}

// ---------- Shops ----------

function createShop(run: RunState): ShopState {
  return withRng(run, (rng) => {
    const cards = rng.shuffle(REWARD_POOL).slice(0, 2);
    const rare = rng.pick(RARE_POOL);
    const relics = rng.shuffle(RELIC_POOL.filter((id) => !run.relics.includes(id))).slice(0, 2 - (levelRule(run.levels, 'shopRelics') ?? 0));
    const potion = rng.pick(potionPool(run.act));
    const sky = rng.pick(SKY_POOL);
    const item = (id: string, range: readonly [number, number]) => ({ id, price: shopPrice(run, rng.int(...range)), sold: false });
    return {
      cards: [...cards.map((id) => item(id, SHOP_PRICES.card)), item(rare, SHOP_PRICES.rare)],
      relics: relics.map((id) => item(id, SHOP_PRICES.relic)),
      potions: [item(potion, SHOP_PRICES.potion)],
      sky: [item(sky, SHOP_PRICES.sky)],
      removalPrice: shopPrice(run, SHOP_PRICES.removal),
      removalUsed: false,
    };
  });
}

/** A shop price, after the Storm ladder's increase and the Golden Scale's discount. */
function shopPrice(run: RunState, price: number): number {
  const raised = Math.round((price * (100 + (levelRule(run.levels, 'shopPrices') ?? 0))) / 100);
  return run.relics.includes('goldenScale') ? discounted(raised) : raised;
}

const discounted = (price: number) => Math.round(price * GOLDEN_SCALE_PRICE);

export type ShopResult = { ok: true } | { ok: false; reason: string };

function pay(run: RunState, price: number): ShopResult {
  if (!run.shop) return { ok: false, reason: t('err.notInShop') };
  if (run.gold < price) return { ok: false, reason: t('err.noGold') };
  run.gold -= price;
  return { ok: true };
}

export function buyCard(run: RunState, index: number): ShopResult {
  const item = run.shop?.cards[index];
  if (!item || item.sold) return { ok: false, reason: t('err.soldOut') };
  const paid = pay(run, item.price);
  if (!paid.ok) return paid;
  item.sold = true;
  addCardToDeck(run, item.id);
  return paid;
}

export function buyRelic(run: RunState, index: number): ShopResult {
  const item = run.shop?.relics[index];
  if (!item || item.sold) return { ok: false, reason: t('err.soldOut') };
  const paid = pay(run, item.price);
  if (!paid.ok) return paid;
  item.sold = true;
  gainRelic(run, item.id);
  return paid;
}

export function buyPotion(run: RunState, index: number): ShopResult {
  const item = run.shop?.potions[index];
  if (!item || item.sold) return { ok: false, reason: t('err.soldOut') };
  if (run.potions.length >= beltSize(run)) return { ok: false, reason: t('err.beltFull') };
  const paid = pay(run, item.price);
  if (!paid.ok) return paid;
  item.sold = true;
  run.potions.push(item.id);
  return paid;
}

/** Buys a weather card for the sky deck. */
export function buySky(run: RunState, index: number): ShopResult {
  const item = run.shop?.sky[index];
  if (!item || item.sold) return { ok: false, reason: t('err.soldOut') };
  const paid = pay(run, item.price);
  if (!paid.ok) return paid;
  item.sold = true;
  run.sky.push(getSkyCard(item.id).id);
  return paid;
}

/** Why a weather card can't leave the sky deck, or null if it can. */
export function skyRemovalBlocked(run: RunState, index: number): string | null {
  const id = run.sky[index];
  if (run.sky.length <= MIN_SKY) return t('err.minSky', { n: MIN_SKY });
  if (id === undefined) return t('err.noWeather');
  return null;
}

/** Removes a card from the deck, once per shop visit. */
export function removeCard(run: RunState, deckIndex: number): ShopResult {
  if (!run.shop || run.shop.removalUsed) return { ok: false, reason: t('err.removalUsed') };
  if (!run.deck[deckIndex]) return { ok: false, reason: t('err.noCard') };
  if (run.deck.length <= 1) return { ok: false, reason: t('err.deckMin') };
  const paid = pay(run, run.shop.removalPrice);
  if (!paid.ok) return paid;
  run.shop.removalUsed = true;
  run.deck.splice(deckIndex, 1);
  return paid;
}

// ---------- Helpers ----------

/** An amount cut by a level rule's percentage, if the rule applies. */
function lessPercent(amount: number, percent = 0, round: (n: number) => number = (n) => n): number {
  return percent ? round((amount * (100 - percent)) / 100) : amount;
}

/** Heals up to max HP; returns how much was healed. */
export function heal(run: RunState, amount: number): number {
  const healed = Math.min(amount, run.maxHp - run.hp);
  run.hp += healed;
  return healed;
}

/**
 * Adds a relic to the run. A few do something the moment you get them: the
 * Hearty Stew raises max HP, the Belt Pouch comes with a potion, and the
 * Golden Scale also discounts the shop you're in.
 */
export function gainRelic(run: RunState, id: string): void {
  run.relics.push(getRelic(id).id);
  if (id === 'thunderDrum' || id === 'cloudSeed') rollWeathers(run);
  if (id === 'heartyStew') {
    run.maxHp += HEARTY_STEW_MAX_HP;
    run.hp += HEARTY_STEW_MAX_HP;
  }
  if (id === 'beltPouch' && run.potions.length < beltSize(run)) {
    run.potions.push(withRng(run, (rng) => rng.pick(potionPool(run.act))));
  }
  if (id === 'goldenScale' && run.shop) {
    const shop = run.shop;
    for (const item of [...shop.cards, ...shop.relics, ...shop.potions, ...shop.sky]) {
      if (!item.sold) item.price = discounted(item.price);
    }
    shop.removalPrice = discounted(shop.removalPrice);
  }
}

/** Relics the player doesn't have yet. */
export function relicsLeft(run: RunState): string[] {
  return RELIC_POOL.filter((id) => !run.relics.includes(id));
}

export function randomRelic(run: RunState): string | undefined {
  const options = relicsLeft(run);
  return options.length ? withRng(run, (rng) => rng.pick(options)) : undefined;
}

/** Runs fn with the run's RNG and saves the RNG's new state. */
export function withRng<T>(run: RunState, fn: (rng: Rng) => T): T {
  const rng = Rng.fromState(run.rngState);
  const result = fn(rng);
  run.rngState = rng.getState();
  return result;
}
