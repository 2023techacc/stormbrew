import { describe, expect, it } from 'vitest';
import { CAULDRON_SLOTS, findBrew } from '../src/core/brewing';
import { EXHAUSTION, HAND_SIZE, MAX_POTIONS, playCard, HEALING_PER_FIGHT, healingLimit, cauldronRoom, endTurn, previewCardBrew, setWeather, usePotion } from '../src/core/combat';
import { BOSS_ID, type MapNode } from '../src/core/map';
import { MAX_RECENT, createRecords, parseRecords, recordRun, suggestedLevels, unlockedLevels } from '../src/core/records';
import {
  GOLDEN_SCALE_PRICE,
  PLAYER_MAX_HP,
  STARTING_GOLD,
  availableNodes,
  beltSize,
  chartSky,
  createRun,
  enterNode,
  finishFight,
  gainRelic,
  rest,
  restHealAmount,
  rewardChoices,
  startFight,
  startNextAct,
  type RunState,
} from '../src/core/run';
import { SAVE_VERSION, makeRunSave, parseRunSave } from '../src/core/save';
import type { CombatState, WeatherId } from '../src/core/types';
import { WEATHER_INTERVAL } from '../src/core/weather';
import { RARE_POOL, REWARD_POOL } from '../src/data/cards';
import { ENEMIES } from '../src/data/enemies';
import { distilledRecipe } from '../src/data/distilled';
import { LADDERS, LADDER_IDS, NO_LEVELS, activeRules, levelRule, maxLevel, type Levels } from '../src/data/levels';
import { weatherEffect } from '../src/i18n/content';
import { enemyHp } from './helpers/data';

/** Puts a node of this type next to the player and walks there. */
const placeAt = (run: RunState, type: MapNode['type']): void => {
  if (run.nodeId === null) enterNode(run, availableNodes(run)[0]?.id ?? '');
  run.map.nodes.test = { id: 'test', floor: 5, lane: 0, type, next: [BOSS_ID] };
  run.map.nodes[run.nodeId ?? '']?.next.push('test');
  enterNode(run, 'test');
};

/** Levels with only some ladders raised. */
const at = (levels: Partial<Levels>): Levels => ({ ...NO_LEVELS, ...levels });

/** The Storm level that adds this rule. */
const levelOf = (id: string) => LADDERS.storm.findIndex((r) => r.id === id) + 1;

const ALL = at({ storm: maxLevel('storm'), rain: maxLevel('rain'), heatwave: maxLevel('heatwave'), snow: maxLevel('snow') });

const finished = (levels: Partial<Levels>, status: 'won' | 'lost'): RunState => ({ ...createRun(1, at(levels)), status, fightsWon: 4 });

/** A fight on the first floors at these levels. */
const fightAt = (levels: Partial<Levels>, seed = 5) => {
  const run = createRun(seed, at(levels));
  placeAt(run, 'fight');
  return startFight(run).state;
};

/** Ends turns until the weather has just changed to this one, on a fight that nobody can lose. */
const nextTurnIn = (state: CombatState, weather: WeatherId) => {
  state.player.hp = 60;
  setWeather(state, weather, 'player');
  for (const enemy of state.enemies) {
    enemy.maxHp = 1000;
    enemy.hp = 500;
    // It leaves the weather alone, and the weather affects it.
    enemy.defId = 'trainingDummy';
  }
  return endTurn(state);
};

describe('weather levels', () => {
  it('add one rule each and keep the ones below, without touching the other ladders', () => {
    for (const ladder of LADDER_IDS) {
      LADDERS[ladder].forEach((rule, i) => {
        expect(levelRule(at({ [ladder]: i }), rule.id)).toBeUndefined();
        expect(levelRule(at({ [ladder]: i + 1 }), rule.id)).toBe(rule.amount);
        expect(levelRule({ ...ALL, [ladder]: 0 }, rule.id)).toBeUndefined();
      });
    }
    expect(levelRule(ALL, 'eliteHp')).toBe(15);
    expect(activeRules(at({ storm: 1, snow: 2 })).map((r) => r.id)).toEqual(['eliteHp', 'startBlock', 'rareCards']);
  });

  it('never share a rule between ladders', () => {
    const ids = activeRules(ALL).map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('refuse levels that do not exist', () => {
    expect(() => createRun(1, at({ snow: maxLevel('snow') + 1 }))).toThrow();
    expect(() => createRun(1, at({ rain: -1 }))).toThrow();
  });

  it.each([
    ['fight', 'enemyHp'],
    ['elite', 'eliteHp'],
    ['boss', 'bossHp'],
  ] as const)('%s HP goes up only from its own level', (node, rule) => {
    for (const [level, percent] of [
      [levelOf(rule) - 1, 0],
      [levelOf(rule), levelRule(ALL, rule) ?? 0],
    ] as const) {
      const run = createRun(3, at({ storm: level }));
      placeAt(run, node);
      for (const enemy of startFight(run).state.enemies) {
        expect(enemy.maxHp).toBe(Math.round((enemyHp(enemy.defId) * (100 + percent)) / 100));
        expect(enemy.hp).toBe(enemy.maxHp);
      }
    }
  });

  it('enemies hit harder from Act 2', () => {
    const hpAfterTurn = (level: number, act: number) => {
      const run = createRun(5, at({ storm: level }));
      run.act = act;
      placeAt(run, 'fight');
      const { state } = startFight(run);
      const enemy = state.enemies[0];
      if (!enemy) throw new Error('no enemy');
      state.enemies = [{ ...enemy, defId: 'cinderImp', moveIndex: 0 }];
      endTurn(state);
      return state.player.hp;
    };
    const level = levelOf('enemyDamage');
    expect(hpAfterTurn(level - 1, 2) - hpAfterTurn(level, 2)).toBe(1);
    expect(hpAfterTurn(level, 1)).toBe(hpAfterTurn(level - 1, 1));
  });

  it('start with less gold, and heal less at rest sites and between acts', () => {
    expect(createRun(1, at({ storm: levelOf('startGold') })).gold).toBe(STARTING_GOLD - 30);
    const run = createRun(1, at({ storm: 8 }));
    run.hp = 20;
    expect(restHealAmount(run)).toBe(16);
    expect(rest(run)).toBe(16);
    run.hp = 20;
    expect(startNextAct(run)).toBe(30);
  });

  it('raise shop prices, and the Golden Scale discounts the raised price once', () => {
    const shopAt = (level: number) => {
      const run = createRun(9, at({ storm: level }));
      run.gold = 0;
      placeAt(run, 'shop');
      return run;
    };
    const normal = shopAt(levelOf('shopPrices') - 1).shop;
    const run = shopAt(levelOf('shopPrices'));
    const price = run.shop?.cards[0]?.price ?? 0;
    expect(price).toBe(Math.round((normal?.cards[0]?.price ?? 0) * 1.2));
    gainRelic(run, 'goldenScale');
    expect(run.shop?.cards[0]?.price).toBe(Math.round(price * GOLDEN_SCALE_PRICE));
  });

  it('Rain: less gold and fewer potions from fights, and fewer cards in shops', () => {
    const win = (seed: number, rain: number) => {
      const run = createRun(seed, at({ rain }));
      placeAt(run, 'fight');
      const { state } = startFight(run);
      state.status = 'won';
      return finishFight(run, state);
    };
    const seeds = Array.from({ length: 200 }, (_, i) => i);
    for (const seed of seeds.slice(0, 20)) expect(win(seed, 1).gold).toBe(Math.round(win(seed, 0).gold * 0.75));
    const potions = (rain: number) => seeds.filter((seed) => win(seed, rain).potion).length;
    expect(potions(1)).toBe(potions(0));
    expect(potions(2)).toBeLessThan(potions(1) * 0.75);
    expect(potions(2)).toBeGreaterThan(0);
    const shopCards = (rain: number) => {
      const run = createRun(2, at({ rain }));
      placeAt(run, 'shop');
      return run.shop?.cards.length;
    };
    expect([shopCards(3), shopCards(4)]).toEqual([3, 2]);
  });

  it('Rain: rain helps the enemies, and only rain', () => {
    const wet = fightAt({ rain: 5 });
    const events = nextTurnIn(wet, 'rain');
    expect(wet.weather.current).toBe('rain');
    expect(wet.enemies[0]?.hp).toBe(502);
    expect(events).toContainEqual({ type: 'enemyHeal', index: 0, amount: 2 });
    const dry = fightAt({ rain: 5 });
    nextTurnIn(dry, 'clear');
    expect(dry.enemies[0]?.hp).toBe(500);
  });

  it('Rain: the cauldron holds one element fewer, only in rain, and never fewer than two', () => {
    const state = fightAt({ rain: 5 });
    expect(cauldronRoom(state)).toBe(CAULDRON_SLOTS);
    // Elements already in the cauldron stay when the rain comes; the next one brews first.
    state.cauldron = ['earth', 'earth', 'fire'];
    setWeather(state, 'rain', 'player');
    expect(cauldronRoom(state)).toBe(CAULDRON_SLOTS - 1);
    expect(state.cauldron).toHaveLength(3);
    const dew = { type: 'addElement', element: 'water' } as const;
    expect(previewCardBrew(state, { effects: [dew] })?.recipe.id).toBe(findBrew(state.cauldron).recipe.id);
    state.cauldronSlots = 2;
    expect(cauldronRoom(state)).toBe(2);
    expect(cauldronRoom(Object.assign(fightAt({ rain: 2 }), { weather: state.weather }))).toBe(CAULDRON_SLOTS);
  });

  it('Rain: a card that brings the rain and an element counts the smaller cauldron', () => {
    const state = fightAt({ rain: 5 });
    state.cauldron = ['fire', 'fire'];
    const effects = [{ type: 'setWeather', weather: 'rain' }, { type: 'addElement', element: 'water' }] as const;
    expect(previewCardBrew(state, { effects })?.recipe.id).toBe('fireball');
    delete state.rules;
    expect(previewCardBrew(state, { effects })).toBeNull();
  });

  it('Heatwave: less max HP, more Burn, and a slow start to fights', () => {
    expect(createRun(1, at({ heatwave: 1 }))).toMatchObject({ hp: PLAYER_MAX_HP - 5, maxHp: PLAYER_MAX_HP - 5 });
    const burnAfter = (heatwave: number) => {
      const state = fightAt({ heatwave });
      nextTurnIn(state, 'heatwave');
      return [state.player.statuses.burn, state.enemies[0]?.statuses.burn];
    };
    expect(burnAfter(1)).toEqual([1, 1]);
    expect(burnAfter(2)).toEqual([2, 1]);
    const state = fightAt({ heatwave: 5 });
    expect(state.player.statuses.burn).toBe(1);
    expect(state.player.energy).toBe(state.player.maxEnergy - 1);
    nextTurnIn(state, 'clear');
    expect(state.player.energy).toBe(state.player.maxEnergy);
  });

  it('Heatwave: healing is halved, rounded up, only in a Heatwave', () => {
    const drink = (heatwave: number, weather: WeatherId) => {
      const state = fightAt({ heatwave });
      setWeather(state, weather, 'player');
      state.player.hp = 40;
      state.potions = ['thaw'];
      usePotion(state, 0);
      return state.player.hp - 40;
    };
    expect([drink(2, 'heatwave'), drink(3, 'heatwave'), drink(3, 'clear')]).toEqual([3, 2, 3]);
  });

  it('the last card of a weather at level 3 stays in the sky deck', () => {
    const chart = (rain: number, sky: string[]) => {
      const run = createRun(1, at({ rain }));
      run.sky = sky;
      return chartSky(run, 0).ok;
    };
    expect(chart(2, ['rain', 'clear', 'snow'])).toBe(true);
    expect(chart(3, ['rain', 'clear', 'snow'])).toBe(false);
    expect(chart(3, ['rain', 'monsoon', 'snow'])).toBe(true);
    expect(chart(3, ['snow', 'rain', 'clear'])).toBe(true);
  });

  it("a fight's weather text matches its rules", () => {
    expect(weatherEffect('snow')).toBe('Block does not wear off.');
    expect(weatherEffect('snow', fightAt({ snow: 3 }).rules)).toContain('15');
    expect(weatherEffect('heatwave', fightAt({ heatwave: 3 }).rules)).toMatch(/You: \+1.*50%/);
    expect(weatherEffect('rain', fightAt({ rain: 5 }).rules)).toMatch(/Cauldron −1.*recover 2 HP/);
    expect(weatherEffect('rain', fightAt({ rain: 2 }).rules)).toBe(weatherEffect('rain'));
  });

  it('Snow: Block for the enemies, a limit on yours, and fewer cards', () => {
    const state = fightAt({ snow: 5 });
    for (const enemy of state.enemies) expect(enemy.block).toBe(5);
    expect(state.hand).toHaveLength(HAND_SIZE - 1);
    state.player.block = 500;
    nextTurnIn(state, 'snow');
    expect(state.player.block).toBe(15);
    expect(state.hand).toHaveLength(HAND_SIZE);
    const run = createRun(1, at({ snow: 5 }));
    // Even with two brews to distill, one choice stays a random card.
    const choices = rewardChoices(run, ['fireball', 'tonic']);
    expect(choices).toHaveLength(2);
    expect(choices.filter((id) => distilledRecipe(id))).toHaveLength(1);
    expect(rewardChoices(run, [], 'boss')).toHaveLength(2);
  });

  it('Storm: less healing in a fight, and elites and bosses always hurt', () => {
    expect(healingLimit(fightAt({ storm: 8 }))).toBe(HEALING_PER_FIGHT);
    expect(healingLimit(fightAt({ storm: 9 }))).toBe(4);
    const hpAfterBlockedHit = (storm: number, node: MapNode['type']) => {
      const run = createRun(5, at({ storm }));
      placeAt(run, node);
      const { state } = startFight(run);
      state.enemies = state.enemies.slice(0, 1).map((e) => ({ ...e, defId: 'cinderImp', moveIndex: 0, cauldron: [] }));
      state.player.block = 500;
      endTurn(state);
      return state.player.hp;
    };
    expect(hpAfterBlockedHit(9, 'boss')).toBe(PLAYER_MAX_HP);
    expect(hpAfterBlockedHit(10, 'boss')).toBe(PLAYER_MAX_HP - 1);
    expect(hpAfterBlockedHit(10, 'elite')).toBe(PLAYER_MAX_HP - 1);
    expect(hpAfterBlockedHit(10, 'fight')).toBe(PLAYER_MAX_HP);
  });

  it('Storm: several blocked hits of one attack cost 1 HP, not 1 each', () => {
    const id = Object.keys(ENEMIES).find((e) => ENEMIES[e]?.moves.some((m) => m.damage && (m.hits ?? 1) > 1)) ?? '';
    const run = createRun(5, at({ storm: 10 }));
    placeAt(run, 'boss');
    const { state } = startFight(run);
    const moveIndex = ENEMIES[id]?.moves.findIndex((m) => m.damage && (m.hits ?? 1) > 1) ?? 0;
    state.enemies = state.enemies.slice(0, 1).map((e) => ({ ...e, defId: id, moveIndex, cauldron: [] }));
    state.player.block = 500;
    const events = endTurn(state);
    expect(events.filter((e) => e.type === 'damage' && e.target.side === 'player').length).toBeGreaterThan(1);
    expect(state.player.hp).toBe(PLAYER_MAX_HP - 1);
  });

  it.each([
    ['rain', 'rain', 7],
    ['heatwave', 'heatwave', 6],
    ['snow', 'snow', 6],
  ] as const)('%s lasts a turn longer, and the other weathers do not', (ladder, weather, level) => {
    const turnsOf = (n: number, w: WeatherId) => {
      const state = fightAt({ [ladder]: n });
      setWeather(state, w, 'player');
      return state.weather.nextChangeTurn - state.turn;
    };
    expect(turnsOf(level - 1, weather)).toBe(WEATHER_INTERVAL);
    expect(turnsOf(level, weather)).toBe(WEATHER_INTERVAL + 1);
    expect(turnsOf(level, 'storm')).toBe(WEATHER_INTERVAL);
  });

  it('Rain: fewer relics in shops, and the oldest element washes away each turn', () => {
    const relics = (rain: number) => {
      const run = createRun(2, at({ rain }));
      placeAt(run, 'shop');
      return run.shop?.relics.length;
    };
    expect([relics(5), relics(6)]).toEqual([2, 1]);
    const cauldronAfter = (rain: number, weather: WeatherId, exposed: boolean) => {
      const state = fightAt({ rain });
      setWeather(state, weather, 'player');
      state.player.exposed = exposed;
      state.cauldron = ['fire', 'earth'];
      const washed = endTurn(state).filter((e) => e.type === 'washAway');
      return [washed.length, state.cauldron[0]];
    };
    expect(cauldronAfter(8, 'rain', true)).toEqual([1, 'earth']);
    expect(cauldronAfter(8, 'rain', false)).toEqual([0, 'fire']);
    expect(cauldronAfter(8, 'clear', true)).toEqual([0, 'fire']);
    expect(cauldronAfter(7, 'rain', true)).toEqual([0, 'fire']);
  });

  it('Rain: a smaller potion belt, and nothing to catch as the weather changes', () => {
    expect([beltSize(createRun(1, at({ rain: 8 }))), beltSize(createRun(1, at({ rain: 9 })))]).toEqual([MAX_POTIONS, MAX_POTIONS - 1]);
    const caught = (rain: number, changes: boolean) => {
      const state = fightAt({ rain });
      state.enemies.forEach((e) => Object.assign(e, { defId: 'cinderImp', cauldron: [] }));
      setWeather(state, 'snow', 'player');
      if (changes) Object.assign(state.weather, { nextChangeTurn: state.turn + 1, forecast: ['rain', 'clear'] });
      state.player.exposed = true;
      state.cauldron = [];
      endTurn(state);
      expect(state.weather.current).toBe(changes ? 'rain' : 'snow');
      return state.cauldron.length;
    };
    expect([caught(9, true), caught(10, true), caught(10, false)]).toEqual([1, 0, 1]);
  });

  it('Heatwave: a little Burn stays on you, only in the open in a Heatwave', () => {
    const burnAfter = (heatwave: number, weather: WeatherId, burn: number, exposed = true) => {
      const state = fightAt({ heatwave });
      setWeather(state, weather, 'player');
      state.player.exposed = exposed;
      state.player.statuses.burn = burn;
      const caught = endTurn(state).filter((e) => e.type === 'status' && e.target.side === 'player' && e.status === 'burn');
      return (state.player.statuses.burn ?? 0) - caught.reduce((sum, e) => sum + ('amount' in e ? e.amount : 0), 0);
    };
    expect(burnAfter(6, 'heatwave', 3)).toBe(2);
    expect(burnAfter(7, 'heatwave', 3)).toBe(3);
    expect(burnAfter(7, 'heatwave', 3, false)).toBe(2);
    expect(burnAfter(7, 'heatwave', 5)).toBe(4);
    expect(burnAfter(7, 'clear', 3)).toBe(2);
  });

  it('Heatwave: Burn hurts more, and the open makes you Weak', () => {
    const after = (heatwave: number, exposed: boolean) => {
      const state = fightAt({ heatwave });
      state.enemies.forEach((e) => Object.assign(e, { defId: 'cinderImp', cauldron: [] }));
      setWeather(state, 'heatwave', 'player');
      Object.assign(state.player, { exposed, block: 500, statuses: { burn: 2 } });
      const events = endTurn(state);
      const burned = events.find((e) => e.type === 'damage' && e.source === 'burn' && e.target.side === 'player');
      return [burned && 'amount' in burned ? burned.amount : 0, state.player.statuses.weak ?? 0];
    };
    expect(after(8, true)).toEqual([2, 0]);
    expect(after(9, true)).toEqual([3, 0]);
    expect(after(10, true)).toEqual([3, 1]);
    expect(after(10, false)).toEqual([3, 0]);
  });

  it('from Act 2, long fights are exhausting and enemies keep their guard up', () => {
    const act = (n: number) => {
      const run = createRun(5, at({ heatwave: 8, snow: 8 }));
      run.act = n;
      placeAt(run, 'fight');
      return startFight(run).state;
    };
    expect(act(1).rules).toMatchObject({ exhaustion: undefined, enemyGuard: undefined });
    const state = act(2);
    expect(state.enemies[0]?.block).toBe(5 + 2);
    state.player.statuses = {};
    const hp = () => {
      state.player.hp = 60;
      const events = nextTurnIn(state, 'clear');
      return [state.turn, state.player.hp, events.some((e) => e.type === 'damage' && e.source === 'exhaustion')];
    };
    for (let turn = 2; turn <= 7; turn++) expect(hp()).toEqual([turn, 60, false]);
    expect(hp()).toEqual([8, 60 - EXHAUSTION, true]);
  });

  it('Snow: Slush joins each fight, not the deck', () => {
    const run = createRun(5, at({ snow: 7 }));
    const size = run.deck.length;
    placeAt(run, 'fight');
    const { state } = startFight(run);
    const cards = [...state.hand, ...state.drawPile];
    expect(cards.filter((c) => c.defId === 'slush')).toHaveLength(1);
    expect(cards).toHaveLength(size + 1);
    expect(run.deck).toHaveLength(size);
    expect([...REWARD_POOL, ...RARE_POOL]).not.toContain('slush');
    // Playing it clears it out of the fight.
    state.hand = [{ uid: 999, defId: 'slush' }];
    expect(playCard(state, 999).ok).toBe(true);
    expect([...state.hand, ...state.discardPile].some((c) => c.uid === 999)).toBe(false);
  });

  it('Snow: one more Strike to start with, and a card fewer in the open', () => {
    const strikes = (snow: number) => createRun(1, at({ snow })).deck.filter((c) => c.id === 'strike').length;
    expect(strikes(9)).toBe(strikes(8) + 1);
    const drawn = (snow: number, weather: WeatherId, exposed: boolean) => {
      const state = fightAt({ snow });
      // An enemy that doesn't change the weather.
      state.enemies.forEach((e) => Object.assign(e, { defId: 'cinderImp', cauldron: [] }));
      setWeather(state, weather, 'player');
      state.player.exposed = exposed;
      endTurn(state);
      return state.hand.length;
    };
    expect(drawn(10, 'snow', true)).toBe(HAND_SIZE - 1);
    expect(drawn(10, 'snow', false)).toBe(HAND_SIZE);
    expect(drawn(10, 'clear', true)).toBe(HAND_SIZE);
    expect(drawn(9, 'snow', true)).toBe(HAND_SIZE);
  });

  it('leave fights at level 0 as they were', () => {
    const state = fightAt({});
    expect(state.player).toMatchObject({ block: 0, statuses: {}, energy: state.player.maxEnergy });
    expect(state.hand).toHaveLength(HAND_SIZE);
    expect(state.enemies[0]?.block).toBe(0);
  });

  it('older saves keep their storm level, or start at 0', () => {
    const { levels: _, ...old } = createRun(4);
    const load = (run: object, version: number) =>
      parseRunSave(JSON.stringify({ ...makeRunSave(run as RunState, { name: 'map' }), version }));
    expect(load(old, 6)?.version).toBe(SAVE_VERSION);
    expect(load(old, 6)?.run.levels).toEqual(NO_LEVELS);
    expect(load({ ...old, stormLevel: 3 }, 7)?.run.levels).toEqual(at({ storm: 3 }));
  });
});

describe('records', () => {
  it('each ladder unlocks on its own, by winning on its highest open level', () => {
    const records = createRecords();
    expect(unlockedLevels(records)).toEqual(NO_LEVELS);
    expect(recordRun(records, finished({}, 'lost'), 1)).toEqual({});
    expect(recordRun(records, finished({}, 'won'), 2)).toEqual({ storm: 1, rain: 1, heatwave: 1, snow: 1 });
    expect(recordRun(records, finished({}, 'won'), 3)).toEqual({});
    expect(recordRun(records, finished({ storm: 1, snow: 1 }, 'lost'), 4)).toEqual({});
    expect(suggestedLevels(records)).toEqual(at({ storm: 1, snow: 1 }));
    expect(recordRun(records, finished({ storm: 1, snow: 1 }, 'won'), 5)).toEqual({ storm: 2, snow: 2 });
    expect(recordRun(records, finished({ snow: 2 }, 'won'), 6)).toEqual({ snow: 3 });
    expect(records).toMatchObject({ runs: 6, wins: 4, fightsWon: 24, best: { storm: 1, rain: 0, heatwave: 0, snow: 2 } });
    records.best = { ...ALL };
    expect(unlockedLevels(records)).toEqual(ALL);
  });

  it('refuse a run still being played, and keep only the latest runs', () => {
    const records = createRecords();
    expect(() => recordRun(records, createRun(1), 0)).toThrow();
    for (let i = 0; i < MAX_RECENT + 3; i++) recordRun(records, finished({}, 'lost'), i);
    expect(records.recent).toHaveLength(MAX_RECENT);
    expect(records.recent[0]?.endedAt).toBe(MAX_RECENT + 2);
  });

  it('survive saving, bad data, and an update from storm levels only', () => {
    const records = createRecords();
    recordRun(records, finished({ rain: 0 }, 'won'), 123);
    expect(parseRecords(JSON.stringify(records))).toEqual(records);
    for (const bad of [null, '{', 'null', '[]', '{"runs":-1,"recent":[null,3]}']) expect(parseRecords(bad)).toEqual(createRecords());
    const old = parseRecords('{"wins":1,"bestStorm":99,"recent":[{"won":true,"stormLevel":2,"floor":33,"endedAt":5}]}');
    expect(old.best).toEqual(at({ storm: maxLevel('storm') }));
    expect(old.recent).toEqual([{ won: true, levels: at({ storm: 2 }), floor: 33, endedAt: 5 }]);
    expect(parseRecords('{"bestStorm":null}').best).toBeNull();
  });
});
