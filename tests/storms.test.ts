import { describe, expect, it } from 'vitest';
import { endTurn } from '../src/core/combat';
import { BOSS_ID, type MapNode } from '../src/core/map';
import { MAX_RECENT, createRecords, parseRecords, recordRun, suggestedStorm, unlockedStorm } from '../src/core/records';
import {
  GOLDEN_SCALE_PRICE,
  STARTING_GOLD,
  availableNodes,
  createRun,
  enterNode,
  gainRelic,
  rest,
  restHealAmount,
  startFight,
  startNextAct,
  type RunState,
} from '../src/core/run';
import { SAVE_VERSION, makeRunSave, parseRunSave } from '../src/core/save';
import { MAX_STORM_LEVEL, STORM_RULES, stormRule } from '../src/data/storms';
import { enemyHp } from './helpers/data';

/** Puts a node of this type next to the player and walks there. */
const placeAt = (run: RunState, type: MapNode['type']): void => {
  if (run.nodeId === null) enterNode(run, availableNodes(run)[0]?.id ?? '');
  run.map.nodes.test = { id: 'test', floor: 5, lane: 0, type, next: [BOSS_ID] };
  run.map.nodes[run.nodeId ?? '']?.next.push('test');
  enterNode(run, 'test');
};

const levelOf = (id: string) => STORM_RULES.findIndex((r) => r.id === id) + 1;

const finished = (stormLevel: number, status: 'won' | 'lost'): RunState => ({ ...createRun(1, stormLevel), status, fightsWon: 4 });

describe('storm levels', () => {
  it('add one rule each and keep the ones below', () => {
    STORM_RULES.forEach((rule, i) => {
      expect(stormRule(i, rule.id)).toBeUndefined();
      expect(stormRule(i + 1, rule.id)).toBe(rule.amount);
      expect(stormRule(MAX_STORM_LEVEL, rule.id)).toBe(rule.amount);
    });
    expect(() => createRun(1, MAX_STORM_LEVEL + 1)).toThrow();
    expect(() => createRun(1, -1)).toThrow();
  });

  it.each([
    ['fight', 'enemyHp'],
    ['elite', 'eliteHp'],
    ['boss', 'bossHp'],
  ] as const)('%s HP goes up only from its own level', (node, rule) => {
    for (const [level, percent] of [
      [levelOf(rule) - 1, 0],
      [levelOf(rule), stormRule(MAX_STORM_LEVEL, rule) ?? 0],
    ] as const) {
      const run = createRun(3, level);
      placeAt(run, node);
      for (const enemy of startFight(run).state.enemies) {
        expect(enemy.maxHp).toBe(Math.round((enemyHp(enemy.defId) * (100 + percent)) / 100));
        expect(enemy.hp).toBe(enemy.maxHp);
      }
    }
  });

  it('enemies hit harder from Act 2', () => {
    const hpAfterTurn = (level: number, act: number) => {
      const run = createRun(5, level);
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
    expect(createRun(1, levelOf('startGold')).gold).toBe(STARTING_GOLD - 30);
    const run = createRun(1, MAX_STORM_LEVEL);
    run.hp = 20;
    expect(restHealAmount(run)).toBe(16);
    expect(rest(run)).toBe(16);
    run.hp = 20;
    expect(startNextAct(run)).toBe(30);
  });

  it('raise shop prices, and the Golden Scale discounts the raised price once', () => {
    const shopAt = (level: number) => {
      const run = createRun(9, level);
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

  it('saves from before storm levels continue at level 0', () => {
    const { stormLevel: _, ...old } = createRun(4);
    const loaded = parseRunSave(JSON.stringify({ ...makeRunSave(old as RunState, { name: 'map' }), version: 6 }));
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(loaded?.run.stormLevel).toBe(0);
  });
});

describe('records', () => {
  it('unlock the next level only by winning on the highest one', () => {
    const records = createRecords();
    expect(unlockedStorm(records)).toBe(0);
    expect(recordRun(records, finished(0, 'lost'), 1)).toBeUndefined();
    expect(recordRun(records, finished(0, 'won'), 2)).toBe(1);
    expect(suggestedStorm(records)).toBe(1);
    expect(recordRun(records, finished(0, 'won'), 3)).toBeUndefined();
    expect(recordRun(records, finished(1, 'lost'), 4)).toBeUndefined();
    expect(suggestedStorm(records)).toBe(1);
    expect(recordRun(records, finished(1, 'won'), 5)).toBe(2);
    expect(records).toMatchObject({ runs: 5, wins: 3, fightsWon: 20, bestStorm: 1 });
    records.bestStorm = MAX_STORM_LEVEL;
    expect(unlockedStorm(records)).toBe(MAX_STORM_LEVEL);
  });

  it('refuse a run still being played, and keep only the latest runs', () => {
    const records = createRecords();
    expect(() => recordRun(records, createRun(1), 0)).toThrow();
    for (let i = 0; i < MAX_RECENT + 3; i++) recordRun(records, finished(0, 'lost'), i);
    expect(records.recent).toHaveLength(MAX_RECENT);
    expect(records.recent[0]?.endedAt).toBe(MAX_RECENT + 2);
  });

  it('survive saving, and bad data', () => {
    const records = createRecords();
    recordRun(records, finished(0, 'won'), 123);
    expect(parseRecords(JSON.stringify(records))).toEqual(records);
    for (const bad of [null, '{', 'null', '[]', '{"runs":-1,"recent":[null,3]}']) expect(parseRecords(bad)).toEqual(createRecords());
    expect(parseRecords('{"bestStorm":99}').bestStorm).toBe(MAX_STORM_LEVEL);
  });
});
