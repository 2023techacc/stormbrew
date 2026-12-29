import { getCard } from '../data/cards';
import { getEnemy } from '../data/enemies';
import { RECIPES, SLUDGE, getRecipe } from '../data/recipes';
import { t } from '../i18n';
import { CAULDRON_SLOTS, WEATHER_ELEMENTS, effectsNeedTarget, findBrew, type BrewResult } from './brewing';
import { dealDamage, gainBlock } from './effects';
import { Rng } from './rng';
import type {
  CardInstance,
  DeckCard,
  Effect,
  EffectCondition,
  CombatEvent,
  CombatRules,
  CombatState,
  Combatant,
  EnemyMove,
  ElementId,
  EnemyState,
  LastingId,
  RecipeDef,
  StatusId,
  UnitRef,
  WeatherId,
} from './types';
import {
  HEATWAVE_BURN,
  HEATWAVE_FRENZY,
  STORM_BOLT_DAMAGE,
  STORM_CHARGE,
  addToSky,
  advanceWeather,
  blockPersists,
  createWeather,
  isChangeDue,
  modifyDamage,
  holdWeather,
  overrideWeather,
  scatterForecast,
  skyWeather,
} from './weather';

export const HAND_SIZE = 5;
export const MAX_HAND_SIZE = 10;
export const PLAYER_MAX_ENERGY = 3;
/** Weak units deal this much less attack damage. */
export const WEAK_MULTIPLIER = 0.75;

export const IRON_CAULDRON_BLOCK = 2;
export const GRIMOIRE_BLOCK = 1;

/** Brews, potions and cards can heal this much in one fight, so fighting slowly doesn't pay. */
export const HEALING_PER_FIGHT = 8;

export const BASE_ELEMENTS: readonly ElementId[] = ['fire', 'water', 'earth', 'air'];
export const WEATHERVANE_BLOCK = 3;
/** Potions you can carry (the Bottomless Flask and the Belt Pouch add more). */
export const MAX_POTIONS = 3;
export const BOTTOMLESS_FLASK_POTIONS = 2;
export const BELT_POUCH_POTIONS = 1;
/** Boss relics that give 1 extra energy each turn (each with a catch). */
export const ENERGY_RELICS: readonly string[] = ['stormVow', 'philosophersStone'];
export const SNOW_GLOBE_BLOCK = 3;
/** Lasting cards: the Conductor's damage to every enemy when the weather changes, Steady Hands' Block per brew. */
export const CONDUCTOR_DAMAGE = 8;
export const STEADY_HANDS_BLOCK = 4;
/** Rising Tide's damage per 💧 added, and Noon Sun's each turn in Clear skies; both to every enemy. */
export const RISING_TIDE_DAMAGE = 4;
export const NOON_SUN_DAMAGE = 15;
/** Open Sky's Block for each element the weather drops (it also draws a card). */
export const OPEN_SKY_BLOCK = 3;
export const THUNDERHEAD_BLOCK = 4;
export const HEARTH_BLOCK = 3;
export const SKY_LADLE_DAMAGE = 4;
export const UMBRELLA_BLOCK = 4;
export const DEWCATCHER_BLOCK = 2;
/** What the Alembic can turn Sludge into: the recipes made of two base elements. */
export const BASIC_RECIPES = RECIPES.filter(
  (r) => r.elements.length === 2 && r.elements.every((e) => BASE_ELEMENTS.includes(e)),
).map((r) => r.id);

export interface CombatSetup {
  seed: number;
  /** Card ids, or deck cards with infusions. */
  deck: Array<string | DeckCard>;
  enemies: string[];
  /** Enemies have this % more HP, and hit for this much more (weather levels). */
  enemyHpBonus?: number;
  enemyDamageBonus?: number;
  /** Weather level rules for this fight. */
  rules?: CombatRules;
  playerHp: number;
  playerMaxHp: number;
  startWeather?: WeatherId;
  relics?: string[];
  potions?: string[];
  /** The run's sky deck (weather cards) the forecast is drawn from. */
  sky?: string[];
}

export type PlayResult = { ok: true; events: CombatEvent[] } | { ok: false; reason: string };

export function hasRelic(state: CombatState, relic: string): boolean {
  return state.relics.includes(relic);
}

/** How many potions fit in the belt with these relics. */
export function potionCapacity(relics: readonly string[]): number {
  return (
    MAX_POTIONS +
    (relics.includes('bottomlessFlask') ? BOTTOMLESS_FLASK_POTIONS : 0) +
    (relics.includes('beltPouch') ? BELT_POUCH_POTIONS : 0)
  );
}

/** The Ember Charm adds 1 to every Burn you apply, the Frost Charm to every Weak. */
function charmBonus(state: CombatState, status: StatusId): number {
  return hasRelic(state, status === 'burn' ? 'emberCharm' : 'frostCharm') ? 1 : 0;
}

/** How many copies of a Lasting card have been played this fight. */
export function lastingCount(state: CombatState, card: LastingId): number {
  return state.lasting[card] ?? 0;
}

/** How much healing this fight allows in all. */
export function healingLimit(state: CombatState): number {
  return state.rules?.healCap ?? HEALING_PER_FIGHT;
}

/** How much healing this fight still allows. */
export function healingLeft(state: CombatState): number {
  return state.healingLeft ?? healingLimit(state);
}

/** Whether the player can step under cover (the Storm Vow keeps them out in the open). */
export function canTakeCover(state: CombatState): boolean {
  return !hasRelic(state, 'stormVow');
}

/** Whether a card's Attuned bonus is active in this weather. */
export function isAttuned(defId: string, weather: WeatherId): boolean {
  return getCard(defId).attuned?.weather === weather;
}

/** A card's effects in this weather: its own, its Attuned bonus, then its infusion's element. */
export function cardEffects(card: CardInstance, weather: WeatherId): Effect[] {
  const def = getCard(card.defId);
  const attuned = def.attuned?.weather === weather ? def.attuned.effects : [];
  const infusion: Effect[] = card.infusion ? [{ type: 'addElement', element: card.infusion }] : [];
  return [...def.effects, ...attuned, ...infusion];
}

/** Creates a fight and starts the player's first turn. */
/** The weather a fight starts in: the chosen one, or what a relic says; null means one drawn from the sky. */
export function firstWeatherOf(chosen: WeatherId | undefined, relics: readonly string[]): WeatherId | null {
  return chosen ?? (relics.includes('thunderDrum') ? 'storm' : relics.includes('cloudSeed') ? null : 'clear');
}

export function createCombat(setup: CombatSetup): { state: CombatState; events: CombatEvent[] } {
  const rng = new Rng(setup.seed);
  const relics = setup.relics ?? [];
  const rules = setup.rules ?? {};
  const slush = Array.from({ length: rules.slush ?? 0 }, () => 'slush');
  const deck: CardInstance[] = [...setup.deck, ...slush].map((card, uid) => {
    const { id, infusion } = typeof card === 'string' ? { id: card, infusion: undefined } : card;
    return infusion ? { uid, defId: id, infusion } : { uid, defId: id };
  });
  const cauldron: ElementId[] = relics.includes('copperCauldron') ? [rng.pick(BASE_ELEMENTS)] : [];
  // The Bottomless Flask brings a random potion to every fight, if there's room.
  const potions = [...(setup.potions ?? [])];
  const flask = relics.includes('bottomlessFlask') && potions.length < potionCapacity(relics);
  if (flask) potions.push(rng.pick(BASIC_RECIPES));
  // Cloud Seed: the fight starts in a weather from the sky instead of Clear.
  const start = firstWeatherOf(setup.startWeather, relics) ?? 'sky';
  const state: CombatState = {
    rules,
    player: {
      hp: setup.playerHp,
      maxHp: setup.playerMaxHp,
      block: 0,
      statuses: rules.startBurn ? { burn: rules.startBurn } : {},
      energy: 0,
      maxEnergy: PLAYER_MAX_ENERGY + ENERGY_RELICS.filter((id) => relics.includes(id)).length,
      exposed: true,
    },
    enemies: setup.enemies.map((id) => {
      const def = getEnemy(id);
      const maxHp = Math.round((def.maxHp * (100 + (setup.enemyHpBonus ?? 0))) / 100);
      return {
        defId: id,
        name: def.name,
        hp: maxHp,
        maxHp,
        block: rules.startBlock ?? 0,
        statuses: {},
        moveIndex: 0,
        cauldron: [],
        gatherIndex: 0,
        spoiled: false,
        ...(setup.enemyDamageBonus ? { damageBonus: setup.enemyDamageBonus } : {}),
      };
    }),
    drawPile: rng.shuffle(deck),
    hand: [],
    discardPile: [],
    turn: 0,
    weather: createWeather(rng, start, setup.sky),
    cauldron,
    cauldronSlots:
      CAULDRON_SLOTS + (relics.includes('ironCauldron') ? 1 : 0),
    relics: [...relics],
    potions,
    bottleNext: 0,
    doubleNext: 0,
    brewed: [],
    lasting: {},
    status: 'playing',
    rngState: rng.getState(),
  };
  const events: CombatEvent[] = flask ? [{ type: 'relic', relic: 'bottomlessFlask' }] : [];
  return { state, events: [...events, ...startPlayerTurn(state)] };
}

/** Whether an enemy has reached its second phase (if it has one). */
export function inPhase2(enemy: EnemyState): boolean {
  const phase2 = getEnemy(enemy.defId).phase2;
  return phase2 !== undefined && enemy.hp <= enemy.maxHp * phase2.below;
}

/** The move an enemy will make at the end of this turn (its intent). */
export function currentIntent(enemy: EnemyState): EnemyMove {
  const def = getEnemy(enemy.defId);
  const moves = inPhase2(enemy) && def.phase2 ? def.phase2.moves : def.moves;
  return moves[enemy.moveIndex % moves.length] as EnemyMove;
}

export function isAlive(unit: Combatant): boolean {
  return unit.hp > 0;
}

/** Whether an enemy ignores the harmful effects of a weather. */
export function isWeathered(enemy: EnemyState, weather: WeatherId): boolean {
  return getEnemy(enemy.defId).weathered?.includes(weather) ?? false;
}

/** Why a card can't be played right now, or null if it can. */
export function cannotPlayReason(state: CombatState, card: CardInstance): string | null {
  if (state.status !== 'playing') return t('err.fightOver');
  if (!state.hand.some((c) => c.uid === card.uid)) return t('err.notInHand');
  const limit = state.weather.current === 'snow' ? state.rules?.snowPlays : undefined;
  if (limit && (state.played ?? 0) >= limit) return t('err.tooCold', { n: limit });
  const effects = cardEffects(card, state.weather.current);
  if (getCard(card.defId).cost > state.player.energy) return t('err.noEnergy');
  if (usesCauldronOnly(effects) && state.cauldron.length === 0) return t('err.emptyCauldron');
  return null;
}


/** A card like Stir or Boil Over that does nothing but use what is in the cauldron. */
function usesCauldronOnly(effects: readonly Effect[]): boolean {
  return effects.length > 0 && effects.every((e) => e.type === 'brew' || e.type === 'boilOver' || (e.type === 'if' && e.when === 'fullCauldron'));
}

/**
 * What playing this card would brew (the first brew it triggers), or null if it
 * doesn't brew. Used for previews and to decide whether the card needs a target.
 * Pass a card definition, or `{ effects: cardEffects(instance) }` for an infused card.
 */
export function previewCardBrew(state: CombatState, card: { effects: readonly Effect[] }): BrewResult | null {
  const cauldron = [...state.cauldron];
  // The card may change the weather before it adds elements.
  let weather = state.weather.current;
  for (const effect of card.effects) {
    if (effect.type === 'setWeather') weather = effect.weather;
    const next = state.weather.forecast[0];
    if ((effect.type === 'swapForecast' || effect.type === 'advanceWeather') && next) weather = skyWeather(next);
    const element = effect.type === 'catchWeather' ? WEATHER_ELEMENTS[weather] : undefined;
    if (effect.type === 'addElement' || element) {
      // A full cauldron brews first to make room.
      if (cauldron.length >= state.cauldronSlots) return findBrew(cauldron);
      cauldron.push(effect.type === 'addElement' ? effect.element : (element as ElementId));
    }
    if (effect.type === 'brew') return cauldron.length > 0 ? findBrew(cauldron) : null;
    if (effect.type === 'boilOver') cauldron.length = 0;
  }
  return null;
}

/** Whether playing this card needs an enemy chosen (for itself or the brew it triggers). */
export function cardNeedsTarget(state: CombatState, card: CardInstance): boolean {
  if (getCard(card.defId).target === 'enemy') return true;
  const brew = previewCardBrew(state, { effects: cardEffects(card, state.weather.current) });
  return brew !== null && effectsNeedTarget(brew.recipe.effects);
}

export function playCard(state: CombatState, uid: number, targetIndex?: number): PlayResult {
  const card = state.hand.find((c) => c.uid === uid);
  if (!card) return { ok: false, reason: t('err.notInHand') };
  const reason = cannotPlayReason(state, card);
  if (reason) return { ok: false, reason };

  const def = getCard(card.defId);
  let target: number | undefined;
  if (cardNeedsTarget(state, card)) {
    const enemy = targetIndex === undefined ? undefined : state.enemies[targetIndex];
    if (targetIndex === undefined || !enemy || !isAlive(enemy)) {
      return { ok: false, reason: t('err.chooseEnemy') };
    }
    target = targetIndex;
  }

  // Attuned bonuses count the weather the card is played in.
  const effects = cardEffects(card, state.weather.current);
  state.player.energy -= def.cost;
  state.hand = state.hand.filter((c) => c.uid !== uid);
  state.played = (state.played ?? 0) + 1;
  const events = applyEffects(state, effects, target, def.kind === 'attack');
  if (def.kind === 'attack') events.push(...thunderheads(state));
  // Discard after resolving, so a card that draws can't draw itself. A Lasting card leaves the fight instead.
  if (def.kind !== 'power' && !def.once) state.discardPile.push(card);
  updateStatus(state);
  return { ok: true, events };
}

/**
 * Ends the player's turn: discard the hand, then enemies act, then end-of-round
 * weather resolves, then the next turn starts.
 */
export function endTurn(state: CombatState): CombatEvent[] {
  if (state.status !== 'playing') return [];
  const events: CombatEvent[] = [];
  const before = state.weather.current;

  state.discardPile.push(...state.hand);
  state.hand = [];
  if (!canTakeCover(state)) state.player.exposed = true;
  events.push(...tickBurn(state, { side: 'player' }));
  if (state.player.statuses.weak) state.player.statuses.weak -= 1;
  updateStatus(state);
  if (state.status === 'playing' && state.weather.current === 'rain' && state.player.exposed) {
    for (const element of state.cauldron.splice(0, state.rules?.rainWash ?? 0)) events.push({ type: 'washAway', element });
  }

  state.enemies.forEach((enemy, index) => {
    if (!isAlive(enemy) || state.status !== 'playing') return;
    // Like the player, an enemy's Block wears off when its own turn starts.
    if (!blockPersists(state.weather.current)) enemy.block = 0;
    const move = currentIntent(enemy);
    events.push({ type: 'enemyMove', index, move });
    if (move.weather) events.push(...setWeather(state, move.weather, 'enemy'));
    // The Conductor can strike an enemy down as its own weather arrives.
    if (!isAlive(enemy)) return updateStatus(state);
    if (move.addSky) {
      const cards = move.addSky;
      withRng(state, (rng) => addToSky(state.weather, rng, cards));
      events.push({ type: 'skyAdded', index, cards });
    }
    const block = enemyMoveBlock(move, state.weather.current);
    if (block) {
      gainBlock(enemy, block);
      events.push({ type: 'block', target: { side: 'enemy', index }, amount: block });
    }
    if (move.heal) {
      const healed = Math.min(move.heal, enemy.maxHp - enemy.hp);
      enemy.hp += healed;
      events.push({ type: 'enemyHeal', index, amount: healed });
    }
    if (move.shatter && state.player.block > 0) {
      events.push({ type: 'shatter', amount: state.player.block });
      state.player.block = 0;
    }
    if (move.damage) {
      const amount = enemyAttackDamage(enemy, move, state.weather.current, state.player.exposed);
      const hits = move.hits ?? 1;
      let lost = 0;
      for (let hit = 1; hit <= hits && isAlive(state.player); hit++) {
        const { blocked, hpLost } = dealDamage(state.player, amount);
        lost += hpLost;
        // The Storm ladder's chip damage: Block never stops an attack completely.
        const chip = amount > 0 && hit === hits ? Math.min(state.player.hp, Math.max(0, (state.rules?.chip ?? 0) - lost)) : 0;
        state.player.hp -= chip;
        events.push({ type: 'damage', target: { side: 'player' }, amount: hpLost + chip, blocked });
      }
    }
    if (move.status) {
      const { status, amount } = move.status;
      state.player.statuses[status] = (state.player.statuses[status] ?? 0) + amount;
      events.push({ type: 'status', target: { side: 'player' }, status, amount });
    }
    if (move.stealElement) {
      const element = state.cauldron.pop();
      if (element) {
        events.push({ type: 'steal', index, element });
        const own = getEnemy(enemy.defId).cauldron;
        if (own && enemy.cauldron.length < own.size) enemy.cauldron.push(element);
      }
    }
    enemy.moveIndex += 1;
    events.push(...enemyGatherAndBrew(state, index));
    if (enemy.statuses.burn && state.weather.current === 'rain' && state.rules?.rainDouse) {
      enemy.statuses.burn = 0;
      events.push({ type: 'doused', index });
    }
    events.push(...tickBurn(state, { side: 'enemy', index }));
    if (enemy.statuses.weak) enemy.statuses.weak -= 1;
    updateStatus(state);
  });

  if (state.status === 'playing' && state.weather.current === 'storm') {
    events.push(...stormBolt(state));
    updateStatus(state);
  }

  if (state.status === 'playing') events.push(...startPlayerTurn(state, before));
  return events;
}

/** How much the player's attack will hit for: weather first, then Weak. */
export function playerAttackDamage(
  state: CombatState,
  amount: number,
  element: ElementId | undefined,
): number {
  const modified = modifyDamage(amount, element, state.weather.current);
  return state.player.statuses.weak ? Math.floor(modified * WEAK_MULTIPLIER) : modified;
}

/** What a Heatwave adds to each hit of an attack card on this enemy: brews and potions get nothing. */
function frenzy(state: CombatState, enemy: EnemyState, attackCard: boolean): number {
  return attackCard && state.weather.current === 'heatwave' && enemy.statuses.burn ? HEATWAVE_FRENZY : 0;
}

/**
 * How much an enemy's attack will hit for: its bonuses (Attuned, against a
 * player out in the open, and from the weather levels), then weather, then Weak.
 */
export function enemyAttackDamage(enemy: EnemyState, move: EnemyMove, weather: WeatherId, playerExposed = false): number {
  const attuned = move.attuned?.weather === weather ? (move.attuned.damage ?? 0) : 0;
  const hunting = playerExposed ? (move.exposedBonus ?? 0) : 0;
  const amount = modifyDamage((move.damage ?? 0) + attuned + hunting + (enemy.damageBonus ?? 0), move.element, weather);
  return enemy.statuses.weak ? Math.floor(amount * WEAK_MULTIPLIER) : amount;
}

/** How much Block an enemy's move gives it in this weather. */
export function enemyMoveBlock(move: EnemyMove, weather: WeatherId): number {
  return (move.block ?? 0) + (move.attuned?.weather === weather ? (move.attuned.block ?? 0) : 0);
}

/**
 * Changes the weather outside the schedule. The sky keeps its own beat, but the
 * new weather gets at least MIN_BROUGHT_TURNS of the player's turns (setting the
 * current weather again counts too). The forecast is unchanged.
 */
export function setWeather(
  state: CombatState,
  weather: WeatherId,
  cause: 'player' | 'enemy',
): CombatEvent[] {
  const from = state.weather.current;
  // An enemy acts at the end of the round, so its weather starts counting next turn.
  const firstTurn = cause === 'enemy' ? state.turn + 1 : state.turn;
  withRng(state, (rng) => overrideWeather(state.weather, rng, weather, firstTurn));
  const events: CombatEvent[] = [{ type: 'weather', from, to: weather, cause }];
  if (from !== weather) {
    if (cause === 'enemy') events.push(...rainSpills(state));
    events.push(...weatherChanged(state));
  }
  return events;
}

/** The Rain ladder's rule: Rain that you didn't bring yourself washes out some of the cauldron. */
function rainSpills(state: CombatState): CombatEvent[] {
  const amount = state.weather.current === 'rain' ? (state.rules?.rainSpill ?? 0) : 0;
  return state.cauldron.splice(0, amount).map((element) => ({ type: 'washAway', element }));
}

/** Damage to every enemy from a relic or a Lasting card. Weather and Weak don't change it. */
function damageAll(state: CombatState, amount: number): CombatEvent[] {
  const events: CombatEvent[] = [];
  state.enemies.forEach((enemy, index) => {
    if (!isAlive(enemy)) return;
    const { blocked, hpLost } = dealDamage(enemy, amount);
    events.push({ type: 'damage', target: { side: 'enemy', index }, amount: hpLost, blocked });
  });
  updateStatus(state);
  return events;
}

/** Thunderhead: every attack you play in a Storm (one the attack brought counts) gives Block. */
function thunderheads(state: CombatState): CombatEvent[] {
  const count = lastingCount(state, 'thunderhead');
  if (count === 0 || state.status !== 'playing' || state.weather.current !== 'storm') return [];
  const amount = THUNDERHEAD_BLOCK * count;
  gainBlock(state.player, amount);
  return [{ type: 'lastingEffect', card: 'thunderhead' }, { type: 'block', target: { side: 'player' }, amount }];
}

/** Rising Tide: every 💧 that goes into the cauldron hits all enemies. Hearth: every 🔥 gives Block. */
function elementAdded(state: CombatState, element: ElementId): CombatEvent[] {
  const hearths = element === 'fire' ? lastingCount(state, 'hearth') : 0;
  if (hearths > 0) {
    const amount = HEARTH_BLOCK * hearths;
    gainBlock(state.player, amount);
    return [{ type: 'lastingEffect', card: 'hearth' }, { type: 'block', target: { side: 'player' }, amount }];
  }
  const tides = element === 'water' ? lastingCount(state, 'risingTide') : 0;
  if (tides === 0 || state.status !== 'playing') return [];
  return [{ type: 'lastingEffect', card: 'risingTide' }, ...damageAll(state, RISING_TIDE_DAMAGE * tides)];
}

/** What reacts to the weather changing: a Snow level rule, Weathervane (Block), Wind Chime (a card) and the Conductor (damage). */
function weatherChanged(state: CombatState): CombatEvent[] {
  const events: CombatEvent[] = [];
  const { snowfall } = state.rules ?? {};
  if (snowfall && state.weather.current === 'snow') {
    state.enemies.forEach((enemy, index) => {
      if (!isAlive(enemy)) return;
      gainBlock(enemy, snowfall);
      events.push({ type: 'block', target: { side: 'enemy', index }, amount: snowfall });
    });
  }
  const conductors = lastingCount(state, 'conductor');
  if (conductors > 0 && state.status === 'playing') {
    events.push({ type: 'lastingEffect', card: 'conductor' }, ...damageAll(state, CONDUCTOR_DAMAGE * conductors));
  }
  if (hasRelic(state, 'weathervane')) {
    gainBlock(state.player, WEATHERVANE_BLOCK);
    events.push(
      { type: 'relic', relic: 'weathervane' },
      { type: 'block', target: { side: 'player' }, amount: WEATHERVANE_BLOCK },
    );
  }
  if (hasRelic(state, 'windChime') && state.status === 'playing') {
    events.push({ type: 'relic', relic: 'windChime' }, ...drawCards(state, 1));
  }
  return events;
}

/** `before` is the weather your last turn ended in. */
function startPlayerTurn(state: CombatState, before?: WeatherId): CombatEvent[] {
  const events: CombatEvent[] = [];
  const rules = state.rules ?? {};
  state.turn += 1;
  state.played = 0;

  let changed = false;
  if (!canTakeCover(state)) state.player.exposed = true;
  // The Sky Anchor holds the weather: only cards and enemies change it.
  if (isChangeDue(state.weather, state.turn) && !hasRelic(state, 'skyAnchor')) {
    const from = state.weather.current;
    const to = withRng(state, (rng) => advanceWeather(state.weather, rng, state.turn));
      changed = from !== to;
    if (changed) events.push({ type: 'weather', from, to, cause: 'schedule' });
  }

  if (!blockPersists(state.weather.current)) state.player.block = 0;
  // After Block resets, so a scheduled change's Weathervane Block lasts this turn.
  if (changed) events.push(...rainSpills(state), ...weatherChanged(state));
  if (state.status !== 'playing') return events;
  if (!state.player.exposed && hasRelic(state, 'umbrella')) {
    gainBlock(state.player, UMBRELLA_BLOCK);
    events.push({ type: 'relic', relic: 'umbrella' }, { type: 'block', target: { side: 'player' }, amount: UMBRELLA_BLOCK });
  }

  const weather = state.weather.current;
  if (weather === 'heatwave') {
    for (const ref of livingUnits(state, 'heatwave')) {
      if (ref.side === 'enemy' && rules.heatEnemies) continue;
      const unit = getUnit(state, ref);
      const amount = HEATWAVE_BURN + (ref.side === 'player' ? (rules.heatBurn ?? 0) : 0);
      unit.statuses.burn = (unit.statuses.burn ?? 0) + amount;
      events.push({ type: 'status', target: ref, status: 'burn', amount });
      if (ref.side === 'player' && rules.heatWeak) {
        unit.statuses.weak = (unit.statuses.weak ?? 0) + rules.heatWeak;
        events.push({ type: 'status', target: ref, status: 'weak', amount: rules.heatWeak });
      }
    }
  }
  if (weather === 'rain') events.push(...rainHelpsEnemies(state, rules));
  const { enemyGuard } = rules;
  if (enemyGuard) {
    state.enemies.forEach((enemy, index) => {
      if (!isAlive(enemy)) return;
      gainBlock(enemy, enemyGuard);
      events.push({ type: 'block', target: { side: 'enemy', index }, amount: enemyGuard });
    });
  }

  const isNew = before !== undefined && before !== weather;
  if (!(rules.lateCatch && isNew)) events.push(...catchWeather(state));
  const suns = weather === 'clear' ? lastingCount(state, 'noonSun') : 0;
  if (suns > 0 && state.status === 'playing') {
    events.push({ type: 'lastingEffect', card: 'noonSun' }, ...damageAll(state, NOON_SUN_DAMAGE * suns));
  }
  if (state.status !== 'playing') return events;

  const first = state.turn === 1;
  state.player.energy = state.player.maxEnergy - (first ? (rules.firstEnergy ?? 0) : 0) + (state.player.charge ?? 0);
  delete state.player.charge;
  if (state.turn % 2 === 1 && hasRelic(state, 'skyAnchor')) {
    state.player.energy += 1;
    events.push({ type: 'relic', relic: 'skyAnchor' });
  }
  if (weather === 'rain' && hasRelic(state, 'rainBarrel')) {
    state.player.energy += 1;
    events.push({ type: 'relic', relic: 'rainBarrel' });
  }
  if (weather === 'heatwave' && hasRelic(state, 'kiln')) {
    state.player.energy += 1;
    events.push({ type: 'relic', relic: 'kiln' });
  }
  if (weather === 'storm' && hasRelic(state, 'thunderDrum')) {
    state.player.energy += 1;
    events.push({ type: 'relic', relic: 'thunderDrum' });
  }
  if (weather === 'snow' && hasRelic(state, 'snowGlobe')) {
    gainBlock(state.player, SNOW_GLOBE_BLOCK);
    events.push({ type: 'relic', relic: 'snowGlobe' });
    events.push({ type: 'block', target: { side: 'player' }, amount: SNOW_GLOBE_BLOCK });
  }
  const lantern = weather === 'clear' && hasRelic(state, 'sunlitLantern');
  if (lantern) events.push({ type: 'relic', relic: 'sunlitLantern' });
  const cold = (first ? (rules.firstDraw ?? 0) : 0) + (weather === 'snow' && state.player.exposed ? (rules.snowDraw ?? 0) : 0);
  events.push(...drawCards(state, HAND_SIZE + (lantern ? 1 : 0) - (hasRelic(state, 'philosophersStone') ? 1 : 0) - cold));
  return events;
}

/** The Rain ladder's rule: in Rain, enemies recover HP as your turn starts. */
function rainHelpsEnemies(state: CombatState, rules: CombatRules): CombatEvent[] {
  const events: CombatEvent[] = [];
  state.enemies.forEach((enemy, index) => {
    if (!isAlive(enemy)) return;
    const healed = Math.min(rules.rainHeal ?? 0, enemy.maxHp - enemy.hp);
    if (healed > 0) {
      enemy.hp += healed;
      events.push({ type: 'enemyHeal', index, amount: healed });
    }
  });
  return events;
}

/**
 * Out in the open, the weather's element falls into the cauldron at the start
 * of your turn (once more for each Sky Harvest). If the cauldron is full, it spills.
 */
function catchWeather(state: CombatState): CombatEvent[] {
  const element = WEATHER_ELEMENTS[state.weather.current];
  if (!element || !state.player.exposed) return [];
  const events: CombatEvent[] = [];
  const harvests = lastingCount(state, 'skyHarvest');
  if (harvests > 0) events.push({ type: 'lastingEffect', card: 'skyHarvest' });
  for (let i = 0; i <= harvests; i++) {
    if (state.cauldron.length >= state.cauldronSlots) {
      events.push({ type: 'spill', element });
      continue;
    }
    state.cauldron.push(element);
    events.push({ type: 'element', element, fromWeather: true });
    if (hasRelic(state, 'dewcatcher')) {
      gainBlock(state.player, DEWCATCHER_BLOCK);
      events.push({ type: 'relic', relic: 'dewcatcher' }, { type: 'block', target: { side: 'player' }, amount: DEWCATCHER_BLOCK });
    }
    events.push(...elementAdded(state, element));
    if (hasRelic(state, 'skyLadle')) events.push({ type: 'relic', relic: 'skyLadle' }, ...damageAll(state, SKY_LADLE_DAMAGE));
    const open = lastingCount(state, 'openSky');
    if (open > 0) {
      const amount = OPEN_SKY_BLOCK * open;
      gainBlock(state.player, amount);
      events.push({ type: 'lastingEffect', card: 'openSky' }, { type: 'block', target: { side: 'player' }, amount }, ...drawCards(state, open));
    }
    if (state.status !== 'playing') break;
  }
  return events;
}

/**
 * Steps out into the weather or takes cover. Free, during your turn; the choice
 * you end your turn with decides whether the weather reaches you this round.
 */
export function toggleExposure(state: CombatState): CombatEvent[] {
  if (state.status !== 'playing' || !canTakeCover(state)) return [];
  state.player.exposed = !state.player.exposed;
  return [{ type: 'exposure', exposed: state.player.exposed }];
}

/** Draws cards, shuffling the discard pile into the draw pile when it runs out. */
export function drawCards(state: CombatState, count: number): CombatEvent[] {
  const events: CombatEvent[] = [];
  for (let i = 0; i < count && state.hand.length < MAX_HAND_SIZE; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) break;
      const discard = state.discardPile;
      state.drawPile = withRng(state, (rng) => rng.shuffle(discard));
      state.discardPile = [];
      events.push({ type: 'shuffle' });
    }
    const card = state.drawPile.pop();
    if (card) state.hand.push(card);
  }
  return events;
}

/** Whether an `if` effect works now. If the card already killed its target, nothing carries over to another enemy. */
function conditionHolds(state: CombatState, when: EffectCondition, target?: number): boolean {
  if (when === 'fullCauldron') return state.cauldron.length >= state.cauldronSlots;
  const enemy = target === undefined ? undefined : state.enemies[target];
  if (!enemy || !isAlive(enemy) || !getEnemy(enemy.defId).cauldron) return false;
  return when === 'brewer' || !enemy.spoiled;
}

/** Applies card or brew effects in order. `target` is the chosen enemy, if any; `attackCard` is whether an attack card has them. */
function applyEffects(state: CombatState, effects: readonly Effect[], target?: number, attackCard = false): CombatEvent[] {
  const events: CombatEvent[] = [];
  const targets = (all?: boolean): number[] => {
    if (all) return state.enemies.flatMap((e, i) => (isAlive(e) ? [i] : []));
    if (target !== undefined && state.enemies[target] && isAlive(state.enemies[target])) return [target];
    // No target chosen (shouldn't happen when cardNeedsTarget is respected): use the first living enemy.
    const first = state.enemies.findIndex(isAlive);
    return first >= 0 ? [first] : [];
  };

  for (const effect of effects) {
    if (state.status !== 'playing') break;
    switch (effect.type) {
      case 'damage':
        for (const index of targets(effect.all)) {
          const enemy = state.enemies[index] as EnemyState;
          const amount = playerAttackDamage(state, effect.amount, effect.element) + frenzy(state, enemy, attackCard);
          const { blocked, hpLost } = dealDamage(enemy, amount);
          events.push({ type: 'damage', target: { side: 'enemy', index }, amount: hpLost, blocked });
        }
        updateStatus(state);
        break;
      case 'applyStatus': {
        const amount = effect.amount + charmBonus(state, effect.status);
        for (const index of targets(effect.all)) {
          const enemy = state.enemies[index] as EnemyState;
          enemy.statuses[effect.status] = (enemy.statuses[effect.status] ?? 0) + amount;
          events.push({ type: 'status', target: { side: 'enemy', index }, status: effect.status, amount });
        }
        break;
      }
      case 'block': {
        const outInHeat = state.player.exposed && state.weather.current === 'heatwave';
        const amount = Math.max(0, effect.amount - (outInHeat ? (state.rules?.heatBlock ?? 0) : 0));
        gainBlock(state.player, amount);
        events.push({ type: 'block', target: { side: 'player' }, amount });
        break;
      }
      case 'heal': {
        const left = healingLeft(state);
        const healed = Math.min(effect.amount, left, state.player.maxHp - state.player.hp);
        state.player.hp += healed;
        state.healingLeft = left - healed;
        events.push({ type: 'heal', amount: healed });
        break;
      }
      case 'energy':
        state.player.energy += effect.amount;
        break;
      case 'draw':
        events.push(...drawCards(state, effect.amount));
        break;
      case 'setWeather':
        events.push(...setWeather(state, effect.weather, 'player'));
        break;
      case 'swapForecast': {
        const next = state.weather.forecast[0];
        if (!next) break;
        state.weather.forecast[0] = state.weather.currentCard;
        events.push(...setWeather(state, skyWeather(next), 'player'));
        break;
      }
      case 'scatter':
        withRng(state, (rng) => scatterForecast(state.weather, rng));
        events.push({ type: 'forecast' });
        break;
      case 'advanceWeather': {
        const from = state.weather.current;
        const to = withRng(state, (rng) => advanceWeather(state.weather, rng, state.turn));
              events.push({ type: 'weather', from, to, cause: 'player' });
        if (from !== to) events.push(...weatherChanged(state));
        break;
      }
      case 'holdWeather':
        holdWeather(state.weather, state.turn);
        events.push({ type: 'weather', from: state.weather.current, to: state.weather.current, cause: 'player' });
        break;
      case 'addElement':
        events.push(...addElement(state, effect.element, target));
        break;
      case 'catchWeather': {
        const element = WEATHER_ELEMENTS[state.weather.current];
        if (element) events.push(...addElement(state, element, target));
        break;
      }
      case 'brew':
        events.push(...brew(state, target));
        break;
      case 'bottle':
        state.bottleNext += 1;
        break;
      case 'doubleBrew':
        state.doubleNext += 1;
        break;
      case 'boilOver': {
        const count = state.cauldron.length;
        state.cauldron = [];
        const [index] = targets(false);
        const enemy = index === undefined ? undefined : state.enemies[index];
        if (!enemy || index === undefined || count === 0) break;
        const { blocked, hpLost } = dealDamage(enemy, playerAttackDamage(state, effect.amount * count, undefined) + frenzy(state, enemy, attackCard));
        events.push({ type: 'damage', target: { side: 'enemy', index }, amount: hpLost, blocked });
        updateStatus(state);
        break;
      }
      case 'potionDamage':
        for (const index of targets(false)) {
          const enemy = state.enemies[index] as EnemyState;
          const amount = playerAttackDamage(state, effect.amount + effect.each * state.potions.length, undefined) + frenzy(state, enemy, attackCard);
          const { blocked, hpLost } = dealDamage(enemy, amount);
          events.push({ type: 'damage', target: { side: 'enemy', index }, amount: hpLost, blocked });
        }
        updateStatus(state);
        break;
      case 'gainPotion': {
        if (state.potions.length >= potionCapacity(state.relics)) break;
        const recipeId = withRng(state, (rng) => rng.pick(BASIC_RECIPES));
        state.potions.push(recipeId);
        events.push({ type: 'potionGained', recipeId });
        break;
      }
      case 'steal':
        for (const index of targets(false)) {
          const enemy = state.enemies[index] as EnemyState;
          const element = enemy.cauldron.pop();
          if (!element) continue;
          const kept = state.cauldron.length < state.cauldronSlots;
          if (kept) state.cauldron.push(element);
          events.push({ type: 'pilfer', index, element, kept });
          if (kept) events.push(...elementAdded(state, element));
        }
        break;
      case 'spoil':
        for (const index of targets(false)) {
          const enemy = state.enemies[index] as EnemyState;
          enemy.spoiled = true;
          events.push({ type: 'spoiled', index });
        }
        break;
      case 'if':
        if (conditionHolds(state, effect.when, target)) events.push(...applyEffects(state, effect.effects, target, attackCard));
        break;
      case 'lasting':
        state.lasting[effect.card] = lastingCount(state, effect.card) + 1;
        events.push({ type: 'lasting', card: effect.card });
        break;
      case 'doubleBlock': {
        const block = state.player.block;
        if (block <= 0) break;
        gainBlock(state.player, block);
        events.push({ type: 'block', target: { side: 'player' }, amount: block });
        break;
      }
      case 'blockDamage':
        for (const index of targets(false)) {
          const enemy = state.enemies[index] as EnemyState;
          const { blocked, hpLost } = dealDamage(enemy, playerAttackDamage(state, state.player.block, undefined) + frenzy(state, enemy, attackCard));
          events.push({ type: 'damage', target: { side: 'enemy', index }, amount: hpLost, blocked });
        }
        updateStatus(state);
        break;
    }
  }
  return events;
}

/** Adds an element to the cauldron. Adding to a full cauldron brews it first; a brew always uses at least one slot. */
function addElement(state: CombatState, element: ElementId, target?: number): CombatEvent[] {
  const events: CombatEvent[] = [];
  if (state.cauldron.length >= state.cauldronSlots) events.push(...brew(state, target));
  if (state.status !== 'playing') return events;
  state.cauldron.push(element);
  events.push({ type: 'element', element }, ...elementAdded(state, element));
  return events;
}

/** What a recipe does when you brew it yourself: a weather level can water down its damage. */
export function brewEffects(recipe: RecipeDef, rules: CombatRules | undefined): readonly Effect[] {
  const less = rules?.brewDamage ?? 0;
  if (!less) return recipe.effects;
  return recipe.effects.map((e) => (e.type === 'damage' ? { ...e, amount: Math.max(0, e.amount - less) } : e));
}

/** Brews the cauldron: see findBrew for which recipe is made. Unused elements stay. */
function brew(state: CombatState, target?: number): CombatEvent[] {
  if (state.cauldron.length === 0 || state.status !== 'playing') return [];
  const result = findBrew(state.cauldron);
  const used = result.usedSlots.map((i) => state.cauldron[i] as ElementId);
  state.cauldron = state.cauldron.filter((_, i) => !result.usedSlots.includes(i));
  const events: CombatEvent[] = [];
  let recipe = result.recipe;
  const { heatBrew } = state.rules ?? {};
  if (heatBrew && state.weather.current === 'heatwave') {
    state.player.statuses.burn = (state.player.statuses.burn ?? 0) + heatBrew;
    events.push({ type: 'status', target: { side: 'player' }, status: 'burn', amount: heatBrew });
  }
  // The Alembic turns a failed brew into a random basic one.
  if (recipe.id === SLUDGE.id && hasRelic(state, 'alembic')) {
    recipe = getRecipe(withRng(state, (rng) => rng.pick(BASIC_RECIPES)));
    events.push({ type: 'relic', relic: 'alembic' });
  }
  const event: CombatEvent = { type: 'brew', recipeId: recipe.id, used };
  events.unshift(event);
  recordBrewed(state, recipe.id);
  // Bottling keeps a real recipe for later; Sludge and full potion belts are used as normal.
  if (state.bottleNext > 0 && recipe.id !== SLUDGE.id && state.potions.length < potionCapacity(state.relics)) {
    state.bottleNext -= 1;
    state.potions.push(recipe.id);
    event.bottled = true;
    return [...events, ...afterBrew(state, recipe)];
  }
  const effects = brewEffects(recipe, state.rules);
  events.push(...applyEffects(state, effects, target));
  // Catalyst: the brew works a second time.
  if (state.doubleNext > 0 && recipe.id !== SLUDGE.id) {
    state.doubleNext -= 1;
    events.push(...applyEffects(state, effects, target));
  }
  return [...events, ...afterBrew(state, recipe)];
}

/**
 * What every brew of yours also does: Master's Notes give energy for a big
 * recipe, Steady Hands and the Iron Cauldron give Block, the Grand Grimoire
 * gives Block and draws a card.
 */
function afterBrew(state: CombatState, recipe: RecipeDef): CombatEvent[] {
  if (state.status !== 'playing') return [];
  const events: CombatEvent[] = [];
  if (recipe.elements.length >= 3 && hasRelic(state, 'mastersNotes')) {
    state.player.energy += 1;
    events.push({ type: 'relic', relic: 'mastersNotes' });
  }
  const hands = lastingCount(state, 'steadyHands');
  if (hands > 0) {
    const amount = STEADY_HANDS_BLOCK * hands;
    gainBlock(state.player, amount);
    events.push({ type: 'lastingEffect', card: 'steadyHands' }, { type: 'block', target: { side: 'player' }, amount });
  }
  for (const [relic, amount] of [
    ['ironCauldron', IRON_CAULDRON_BLOCK],
    ['grandGrimoire', GRIMOIRE_BLOCK],
  ] as const) {
    if (!hasRelic(state, relic)) continue;
    gainBlock(state.player, amount);
    events.push({ type: 'relic', relic }, { type: 'block', target: { side: 'player' }, amount });
  }
  if (hasRelic(state, 'grandGrimoire')) events.push(...drawCards(state, 1));
  return events;
}

/**
 * A brewing enemy adds its next element; when its cauldron is full it brews,
 * and the brew's effects are turned against the player.
 */
function enemyGatherAndBrew(state: CombatState, index: number): CombatEvent[] {
  const enemy = state.enemies[index];
  const def = enemy && getEnemy(enemy.defId).cauldron;
  if (!enemy || !def || !isAlive(enemy)) return [];
  const events: CombatEvent[] = [];
  const element = def.gathers[enemy.gatherIndex % Math.max(1, def.gathers.length)];
  if (element && enemy.cauldron.length < def.size) {
    enemy.cauldron.push(element);
    enemy.gatherIndex += 1;
    events.push({ type: 'enemyGather', index, element });
  }
  if (enemy.cauldron.length >= def.size) events.push(...enemyBrew(state, index));
  return events;
}

function enemyBrew(state: CombatState, index: number): CombatEvent[] {
  const enemy = state.enemies[index] as EnemyState;
  const result = enemy.spoiled ? { recipe: SLUDGE, usedSlots: enemy.cauldron.map((_, i) => i) } : findBrew(enemy.cauldron);
  const used = result.usedSlots.map((i) => enemy.cauldron[i] as ElementId);
  enemy.cauldron = enemy.cauldron.filter((_, i) => !result.usedSlots.includes(i));
  enemy.spoiled = false;
  recordBrewed(state, result.recipe.id);
  const events: CombatEvent[] = [{ type: 'enemyBrew', index, recipeId: result.recipe.id, used }];
  for (const effect of result.recipe.effects) {
    if (state.status !== 'playing') break;
    events.push(...applyEnemyBrewEffect(state, index, effect));
    updateStatus(state);
  }
  return events;
}

/** A brew from an enemy's side: attacks and debuffs hit the player; Block and healing go to the enemy. */
function applyEnemyBrewEffect(state: CombatState, index: number, effect: Effect): CombatEvent[] {
  const enemy = state.enemies[index] as EnemyState;
  switch (effect.type) {
    case 'damage': {
      const amount = enemyAttackDamage(enemy, { name: 'brew', damage: effect.amount, element: effect.element }, state.weather.current);
      const { blocked, hpLost } = dealDamage(state.player, amount);
      return [{ type: 'damage', target: { side: 'player' }, amount: hpLost, blocked }];
    }
    case 'applyStatus':
      state.player.statuses[effect.status] = (state.player.statuses[effect.status] ?? 0) + effect.amount;
      return [{ type: 'status', target: { side: 'player' }, status: effect.status, amount: effect.amount }];
    case 'block':
      gainBlock(enemy, effect.amount);
      return [{ type: 'block', target: { side: 'enemy', index }, amount: effect.amount }];
    case 'heal':
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + effect.amount);
      return [];
    case 'setWeather':
      return setWeather(state, effect.weather, 'enemy');
    default:
      // Drawing, energy and cauldron effects mean nothing for an enemy.
      return [];
  }
}

/** What an enemy will brew at the end of this turn, if its cauldron fills up. */
export function enemyBrewPreview(enemy: EnemyState): RecipeDef | null {
  const def = getEnemy(enemy.defId).cauldron;
  if (!def) return null;
  const next = def.gathers[enemy.gatherIndex % Math.max(1, def.gathers.length)];
  const contents = next && enemy.cauldron.length < def.size ? [...enemy.cauldron, next] : [...enemy.cauldron];
  if (contents.length < def.size) return null;
  return enemy.spoiled ? SLUDGE : findBrew(contents).recipe;
}

/** Remembers a brewed recipe so it can be distilled after the fight. */
function recordBrewed(state: CombatState, recipeId: string): void {
  if (recipeId !== SLUDGE.id && !state.brewed.includes(recipeId)) state.brewed.push(recipeId);
}

/** Whether using this potion needs an enemy chosen. */
export function potionNeedsTarget(state: CombatState, index: number): boolean {
  const id = state.potions[index];
  return id !== undefined && effectsNeedTarget(getRecipe(id).effects);
}

/** Drinks a potion: its brew's effects happen right away, for free. */
export function usePotion(state: CombatState, index: number, targetIndex?: number): PlayResult {
  if (state.status !== 'playing') return { ok: false, reason: t('err.fightOver') };
  const id = state.potions[index];
  if (id === undefined) return { ok: false, reason: t('err.noPotion') };
  let target: number | undefined;
  if (potionNeedsTarget(state, index)) {
    const enemy = targetIndex === undefined ? undefined : state.enemies[targetIndex];
    if (targetIndex === undefined || !enemy || !isAlive(enemy)) return { ok: false, reason: t('err.chooseEnemy') };
    target = targetIndex;
  }
  state.potions.splice(index, 1);
  const events: CombatEvent[] = [{ type: 'potion', recipeId: id }, ...applyEffects(state, getRecipe(id).effects, target)];
  updateStatus(state);
  if (hasRelic(state, 'tastingCup') && state.status === 'playing') {
    state.player.energy += 1;
    events.push({ type: 'relic', relic: 'tastingCup' }, ...drawCards(state, 1));
  }
  return { ok: true, events };
}

/** Burn: lose that much HP (ignoring Block) at the end of your turn, then it goes down by 1. */
function tickBurn(state: CombatState, ref: UnitRef): CombatEvent[] {
  const unit = getUnit(state, ref);
  const burn = unit.statuses.burn ?? 0;
  if (burn <= 0 || !isAlive(unit)) return [];
  const more = ref.side === 'player' ? (state.rules?.burnDamage ?? 0) : 0;
  const hpLost = Math.min(unit.hp, burn + more);
  unit.hp -= hpLost;
  const outInHeat = ref.side === 'player' && state.player.exposed && state.weather.current === 'heatwave';
  const stays = outInHeat && state.rules?.burnStays;
  if (!stays) unit.statuses.burn = burn - 1;
  return [{ type: 'damage', target: ref, amount: hpLost, blocked: 0, source: 'burn' }];
}

/** Storm lightning strikes a random unit out in the weather. It charges you: more energy next turn. */
function stormBolt(state: CombatState): CombatEvent[] {
  const candidates = livingUnits(state, 'storm');
  if (candidates.length === 0) return [];
  const ref = withRng(state, (rng) => rng.pick(candidates));
  const { blocked, hpLost } = dealDamage(getUnit(state, ref), STORM_BOLT_DAMAGE);
  if (ref.side === 'player') state.player.charge = STORM_CHARGE;
  const events: CombatEvent[] = [{ type: 'damage', target: ref, amount: hpLost, blocked, source: 'lightning' }];
  updateStatus(state);
  return events;
}

/**
 * The units this weather's harm can reach: out in the open (the player, unless
 * under cover; enemies, unless sheltered) and not protected against it.
 */
function livingUnits(state: CombatState, weather: WeatherId): UnitRef[] {
  const refs: UnitRef[] = [];
  const playerProtected =
    !state.player.exposed ||
    (weather === 'storm' && (hasRelic(state, 'lightningRod') || hasRelic(state, 'thunderDrum'))) ||
    (weather === 'heatwave' && hasRelic(state, 'sunStone'));
  if (isAlive(state.player) && !playerProtected) refs.push({ side: 'player' });
  state.enemies.forEach((enemy, index) => {
    if (isAlive(enemy) && !isWeathered(enemy, weather) && !isSheltered(enemy)) refs.push({ side: 'enemy', index });
  });
  return refs;
}

export function isSheltered(enemy: EnemyState): boolean {
  return getEnemy(enemy.defId).sheltered ?? false;
}

export function getUnit(state: CombatState, ref: UnitRef): Combatant {
  if (ref.side === 'player') return state.player;
  const enemy = state.enemies[ref.index];
  if (!enemy) throw new Error(`No enemy at index ${ref.index}`);
  return enemy;
}

/** Runs fn with the combat's RNG and saves the RNG's new state. */
function withRng<T>(state: CombatState, fn: (rng: Rng) => T): T {
  const rng = Rng.fromState(state.rngState);
  const result = fn(rng);
  state.rngState = rng.getState();
  return result;
}

function updateStatus(state: CombatState): void {
  if (!isAlive(state.player)) state.status = 'lost';
  else if (state.enemies.every((e) => !isAlive(e))) state.status = 'won';
}
