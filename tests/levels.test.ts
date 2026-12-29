import { describe, expect, it } from 'vitest';
import { HAND_SIZE, brewEffects, drawCards, playCard, HEALING_PER_FIGHT, healingLimit, endTurn, setWeather, usePotion } from '../src/core/combat';
import { CLEAR_DRAW } from '../src/core/weather';
import { BOSS_ID, type MapNode } from '../src/core/map';
import { MAX_RECENT, createRecords, parseRecords, recordRun, suggestedLevels, unlockedLevels } from '../src/core/records';
import {
  GOLDEN_SCALE_PRICE,
  PLAYER_MAX_HP,
  STARTING_GOLD,
  availableNodes,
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
import { RARE_POOL, REWARD_POOL } from '../src/data/cards';
import { ENEMIES } from '../src/data/enemies';
import { getRecipe } from '../src/data/recipes';
import { LADDERS, LADDER_IDS, NO_LEVELS, activeRules, levelRule, maxLevel, type Levels } from '../src/data/levels';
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

/** Enemies that don't change the weather. */
const calm = (state: CombatState) => state.enemies.forEach((e) => Object.assign(e, { defId: 'cinderImp', cauldron: [] }));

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
    expect(restHealAmount(run)).toBe(20);
    expect(rest(run)).toBe(20);
    run.hp = 20;
    expect(startNextAct(run)).toBe(42);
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

  it('Rain: less gold and fewer potions from fights', () => {
    const win = (seed: number, rain: number) => {
      const run = createRun(seed, at({ rain }));
      placeAt(run, 'fight');
      const { state } = startFight(run);
      state.status = 'won';
      return finishFight(run, state);
    };
    const seeds = Array.from({ length: 200 }, (_, i) => i);
    for (const seed of seeds.slice(0, 20)) expect(win(seed, 1).gold).toBe(Math.round(win(seed, 0).gold * 0.65));
    const potions = (rain: number) => seeds.filter((seed) => win(seed, rain).potion).length;
    expect(potions(1)).toBe(potions(0));
    expect(potions(2)).toBeLessThan(potions(1) * 0.5);
    expect(potions(2)).toBeGreaterThan(0);
  });

  it('Rain: enemies recover HP each turn, in any weather', () => {
    for (const weather of ['rain', 'clear'] as const) {
      const state = fightAt({ rain: 5 });
      const events = nextTurnIn(state, weather);
      expect(state.enemies[0]?.hp).toBe(501);
      expect(events).toContainEqual({ type: 'enemyHeal', index: 0, amount: 1 });
    }
    const before = fightAt({ rain: 4 });
    nextTurnIn(before, 'rain');
    expect(before.enemies[0]?.hp).toBe(500);
  });

  it('Heatwave: less max HP, and a slow start to fights', () => {
    expect(createRun(1, at({ heatwave: 1 }))).toMatchObject({ hp: PLAYER_MAX_HP - 5, maxHp: PLAYER_MAX_HP - 5 });
    const state = fightAt({ heatwave: 5 });
    expect(state.player.statuses.burn).toBe(1);
    expect(state.player.energy).toBe(state.player.maxEnergy - 1);
    nextTurnIn(state, 'clear');
    expect(state.player.energy).toBe(state.player.maxEnergy);
  });

  /** What happens to you as this turn starts, with nothing else going on. */
  const turnStart = (levels: Partial<Levels>, turn: number) => {
    const state = fightAt(levels);
    calm(state);
    setWeather(state, 'clear', 'player');
    Object.assign(state.player, { statuses: {}, block: 500 });
    Object.assign(state.weather, { nextChangeTurn: 99 });
    for (const enemy of state.enemies) Object.assign(enemy, { block: 0, defId: 'trainingDummy' });
    state.turn = turn - 1;
    endTurn(state);
    const { burn = 0, weak = 0 } = state.player.statuses;
    return { burn, weak, energy: state.player.energy - state.player.maxEnergy, hand: state.hand.length - HAND_SIZE - CLEAR_DRAW, guard: state.enemies[0]?.block };
  };

  it('Heatwave and Snow: some rules come round every few turns, in any weather', () => {
    const none = { burn: 0, weak: 0, energy: 0, hand: 0, guard: 0 };
    expect(turnStart({ heatwave: 1 }, 5)).toEqual(none);
    expect(turnStart({ heatwave: 2 }, 4)).toEqual(none);
    expect(turnStart({ heatwave: 2 }, 5)).toEqual({ ...none, burn: 1 });
    expect(turnStart({ heatwave: 9 }, 5)).toEqual({ ...none, burn: 1, energy: -1 });
    expect(turnStart({ heatwave: 6 }, 8)).toEqual({ ...none, weak: 1 });
    expect(turnStart({ snow: 5 }, 3)).toEqual(none);
    expect(turnStart({ snow: 6 }, 3)).toEqual({ ...none, guard: 3 });
    expect(turnStart({ snow: 9 }, 4)).toEqual(none);
    expect(turnStart({ snow: 10 }, 4)).toEqual({ ...none, hand: -1 });
  });

  it('Snow: Block for the enemies, and fewer cards', () => {
    const state = fightAt({ snow: 5 });
    for (const enemy of state.enemies) expect(enemy.block).toBe(5);
    expect(state.hand).toHaveLength(HAND_SIZE - 1);
    nextTurnIn(state, 'clear');
    expect(state.hand).toHaveLength(HAND_SIZE + CLEAR_DRAW);
    const run = createRun(1, at({ snow: 5 }));
    expect(rewardChoices(run)).toHaveLength(2);
    expect(rewardChoices(run, 'boss')).toHaveLength(2);
  });

  it('Storm: less healing in a fight, and elites and bosses always hurt', () => {
    expect(healingLimit(fightAt({ storm: 8 }))).toBe(HEALING_PER_FIGHT);
    expect(healingLimit(fightAt({ storm: 9 }))).toBe(5);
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

  it('Rain: fewer relics in shops, and the oldest element washes away every third turn', () => {
    const relics = (rain: number) => {
      const run = createRun(2, at({ rain }));
      placeAt(run, 'shop');
      return run.shop?.relics.length;
    };
    expect([relics(5), relics(6)]).toEqual([2, 1]);
    const cauldronAfter = (rain: number, turn: number) => {
      const state = fightAt({ rain });
      calm(state);
      Object.assign(state.weather, { nextChangeTurn: 99 });
      state.turn = turn;
      state.player.exposed = false;
      state.cauldron = ['fire', 'earth'];
      const washed = endTurn(state).filter((e) => e.type === 'washAway');
      return [washed.length, state.cauldron[0]];
    };
    expect(cauldronAfter(8, 3)).toEqual([1, 'earth']);
    expect(cauldronAfter(8, 2)).toEqual([0, 'fire']);
    expect(cauldronAfter(7, 3)).toEqual([0, 'fire']);
  });

  it('Rain: an act boss washes away gold and potions, but not its own rewards', () => {
    const afterBoss = (rain: number, type: 'boss' | 'fight') => {
      const run = createRun(3, at({ rain }));
      placeAt(run, type);
      Object.assign(run, { gold: 120, potions: ['tonic', 'thaw'] });
      const { state } = startFight(run);
      state.status = 'won';
      const rewards = finishFight(run, state);
      return { gold: run.gold - rewards.gold, kept: run.potions.filter((p) => p !== rewards.potion).length, washed: rewards.washed };
    };
    expect(afterBoss(7, 'boss')).toEqual({ gold: 0, kept: 0, washed: { gold: 120, potions: 2 } });
    expect(afterBoss(6, 'boss')).toEqual({ gold: 120, kept: 2, washed: undefined });
    expect(afterBoss(7, 'fight')).toEqual({ gold: 120, kept: 2, washed: undefined });
  });

  it('Rain: from Act 2 brews hit for less, but potions do not', () => {
    const hit = (rain: number, act: number, how: 'brew' | 'potion') => {
      const run = createRun(5, at({ rain }));
      run.act = act;
      placeAt(run, 'fight');
      const { state } = startFight(run);
      state.weather.current = 'clear';
      calm(state);
      state.enemies.splice(1);
      const enemy = Object.assign(state.enemies[0] ?? {}, { hp: 300, maxHp: 300, block: 0 }) as { hp: number };
      state.cauldron = ['fire', 'fire'];
      state.potions = ['fireball'];
      state.hand = [{ uid: 900, defId: 'stir' }];
      expect(how === 'brew' ? playCard(state, 900, 0).ok : usePotion(state, 0, 0).ok).toBe(true);
      return 300 - enemy.hp;
    };
    const full = hit(8, 2, 'brew');
    expect([hit(9, 1, 'brew'), hit(9, 2, 'brew'), hit(9, 2, 'potion')]).toEqual([full, full - 5, full]);
    expect(brewEffects(getRecipe('tonic'), { brewDamage: 5 })).toEqual(getRecipe('tonic').effects);
  });

  it('Rain: nothing to catch as the weather changes', () => {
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
    expect([caught(2, true), caught(3, true), caught(3, false)]).toEqual([1, 0, 1]);
  });

  it('Rain: weather you did not bring washes out your oldest element', () => {
    const cauldronAfter = (rain: number, bring: (state: CombatState) => void) => {
      const state = fightAt({ rain });
      calm(state);
      setWeather(state, 'clear', 'player');
      state.player.exposed = false;
      state.cauldron = ['fire', 'earth', 'fire'];
      bring(state);
      expect(state.weather.current).toBe('snow');
      return state.cauldron;
    };
    const bySky = (state: CombatState) => {
      Object.assign(state.weather, { nextChangeTurn: state.turn + 1, forecast: ['snow', 'clear'] });
      endTurn(state);
    };
    expect(cauldronAfter(9, bySky)).toEqual(['fire', 'earth', 'fire']);
    expect(cauldronAfter(10, bySky)).toEqual(['earth', 'fire']);
    expect(cauldronAfter(10, (state) => setWeather(state, 'snow', 'enemy'))).toEqual(['earth', 'fire']);
    expect(cauldronAfter(10, (state) => setWeather(state, 'snow', 'player'))).toEqual(['fire', 'earth', 'fire']);
  });

  it('Rain: Burn on enemies wears off faster, yours does not', () => {
    const burnAfter = (rain: number) => {
      const state = fightAt({ rain });
      calm(state);
      setWeather(state, 'clear', 'player');
      Object.assign(state.enemies[0] ?? {}, { hp: 300, maxHp: 300, statuses: { burn: 7 } });
      Object.assign(state.player, { block: 500, statuses: { burn: 4 } });
      endTurn(state);
      return [300 - (state.enemies[0]?.hp ?? 0), state.enemies[0]?.statuses.burn, state.player.statuses.burn];
    };
    expect(burnAfter(3)).toEqual([7, 6, 3]);
    expect(burnAfter(4)).toEqual([7, 5, 3]);
  });

  it('Heatwave: the first Block each turn is less, and shuffling costs HP but never the last', () => {
    const blocks = (heatwave: number) => {
      const state = fightAt({ heatwave });
      state.player.energy = 9;
      state.hand = [900, 901].map((uid) => ({ uid, defId: 'defend' }));
      return [900, 901].map((uid) => (playCard(state, uid), state.player.block));
    };
    expect([blocks(2), blocks(3)]).toEqual([[5, 10], [4, 9]]);
    const hpAfterShuffle = (heatwave: number, hp: number) => {
      const state = fightAt({ heatwave });
      state.player.hp = hp;
      state.discardPile.push(...state.drawPile);
      state.drawPile = [];
      drawCards(state, 1);
      return state.player.hp;
    };
    expect([hpAfterShuffle(9, 20), hpAfterShuffle(10, 20), hpAfterShuffle(10, 1)]).toEqual([20, 19, 1]);
  });

  it('Heatwave: hits from elites and bosses burn you, unless Block stops them', () => {
    const burn = (heatwave: number, type: MapNode['type'], block: number) => {
      const run = createRun(5, at({ heatwave }));
      placeAt(run, type);
      const { state } = startFight(run);
      state.enemies = [{ ...(state.enemies[0] as CombatState['enemies'][number]), defId: 'cinderImp', cauldron: [], moveIndex: 0 }];
      setWeather(state, 'clear', 'player');
      Object.assign(state.player, { statuses: {}, block });
      endTurn(state);
      return state.player.statuses.burn ?? 0;
    };
    expect([burn(6, 'elite', 0), burn(7, 'elite', 0), burn(7, 'elite', 500), burn(7, 'fight', 0)]).toEqual([0, 1, 0, 0]);
  });

  it('Heatwave: from Act 2, each brew after the first in a turn burns you', () => {
    const burn = (act: number) => {
      const run = createRun(5, at({ heatwave: 8 }));
      run.act = act;
      placeAt(run, 'fight');
      const { state } = startFight(run);
      state.player.statuses = {};
      return [900, 901, 902].map((uid) => {
        state.cauldron = ['earth', 'earth'];
        state.hand = [{ uid, defId: 'stir' }];
        state.player.energy = 9;
        expect(playCard(state, uid).ok).toBe(true);
        return state.player.statuses.burn ?? 0;
      });
    };
    expect([burn(1), burn(2)]).toEqual([[0, 0, 0], [0, 1, 2]]);
  });

  it('Snow: a limit on cards a turn', () => {
    const plays = (snow: number) => {
      const state = fightAt({ snow });
      calm(state);
      const playAll = () => {
        state.player.energy = 9;
        state.hand = Array.from({ length: 6 }, (_, i) => ({ uid: 900 + i, defId: 'defend' }));
        return state.hand.slice().filter((c) => playCard(state, c.uid).ok).length;
      };
      const first = playAll();
      endTurn(state);
      return [first, playAll()];
    };
    expect([plays(2), plays(3)]).toEqual([[6, 6], [5, 5]]);
  });

  it('Snow: from Act 2, enemies keep their guard up', () => {
    const block = (n: number) => {
      const run = createRun(5, at({ snow: 8 }));
      run.act = n;
      placeAt(run, 'fight');
      return startFight(run).state.enemies[0]?.block;
    };
    expect([block(1), block(2)]).toEqual([5, 5 + 1]);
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

  it('Snow: one more Strike to start with', () => {
    const strikes = (snow: number) => createRun(1, at({ snow })).deck.filter((c) => c.id === 'strike').length;
    expect(strikes(9)).toBe(strikes(8) + 1);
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
    // Version 9 runs started every fight in one weather, chosen at a rest site.
    const { weatherChoices: __, ...fixed } = createRun(4);
    const run = load({ ...fixed, firstWeather: 'snow' }, 9)?.run;
    expect(run?.weatherChoices).toHaveLength(2);
    expect(run).not.toHaveProperty('firstWeather');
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
