import { describe, expect, it } from 'vitest';
import { createCombat, endTurn, playCard, toggleExposure } from '../src/core/combat';
import { BOSS_ID, type MapNode } from '../src/core/map';
import {
  DISTILLS_PER_ACT,
  DISTILL_CHOICES,
  MAX_DISTILLS,
  REWARD_CHOICES,
  availableNodes,
  createRun,
  distill,
  distillChoices,
  enterNode,
  finishFight,
  startFight,
  startNextAct,
  type RunState,
} from '../src/core/run';
import { makeRunSave, parseRunSave } from '../src/core/save';
import { CARDS, RARE_POOL, REWARD_POOL, STARTER_DECK, getCard } from '../src/data/cards';
import { DISTILLED_CARDS, distilledRecipe, essenceId, flaskId } from '../src/data/distilled';
import { RECIPES } from '../src/data/recipes';
import { autoplayRun } from './helpers/autoplay';
import { enemyHp } from './helpers/data';

const placeAt = (run: RunState, type: MapNode['type']): MapNode => {
  if (run.nodeId === null) enterNode(run, availableNodes(run)[0]?.id ?? '');
  const node: MapNode = { id: `test-${type}-${run.visited.length}`, floor: 5, lane: 0, type, next: [BOSS_ID] };
  run.map.nodes[node.id] = node;
  run.map.nodes[run.nodeId ?? '']?.next.push(node.id);
  return enterNode(run, node.id);
};

describe('distilled cards', () => {
  it('every recipe makes a Flask and an Essence', () => {
    expect(Object.keys(DISTILLED_CARDS)).toHaveLength(RECIPES.length * 2);
    for (const recipe of RECIPES) {
      const flask = getCard(flaskId(recipe.id));
      const essence = getCard(essenceId(recipe.id));
      expect(flask.effects).toEqual(recipe.effects);
      expect(essence.effects).toEqual(recipe.elements.map((element) => ({ type: 'addElement', element })));
      expect(flask.cost).toBe(recipe.elements.length - 1);
      expect(distilledRecipe(flask.id)).toBe(recipe.id);
      expect(distilledRecipe(essence.id)).toBe(recipe.id);
    }
    expect(distilledRecipe('strike')).toBeUndefined();
  });

  it("don't clash with normal card ids", () => {
    for (const id of Object.keys(DISTILLED_CARDS)) expect(CARDS[id]).toBeUndefined();
  });

  it('a Flask plays like its brew', () => {
    const s = createCombat({ seed: 1, deck: [flaskId('fireball')], enemies: ['cinderImp'], playerHp: 75, playerMaxHp: 75 }).state;
    const card = s.hand[0];
    if (!card) throw new Error('empty hand');
    expect(playCard(s, card.uid, 0).ok).toBe(true);
    expect(s.enemies[0]?.hp).toBe(enemyHp('cinderImp') - 12);
  });

  it("an Essence adds its recipe's elements", () => {
    const s = createCombat({ seed: 1, deck: [essenceId('thunderhead')], enemies: ['cinderImp'], playerHp: 75, playerMaxHp: 75 }).state;
    const card = s.hand[0];
    if (!card) throw new Error('empty hand');
    expect(playCard(s, card.uid).ok).toBe(true);
    expect([...s.cauldron].sort()).toEqual(['air', 'spark', 'water']);
  });
});

describe('distilling rewards', () => {
  it('fights remember what was brewed, by you or by enemies', () => {
    const s = createCombat({ seed: 1, deck: ['gatherStone', 'gatherStone', 'stir'], enemies: ['mireWitch'], playerHp: 75, playerMaxHp: 75 }).state;
    toggleExposure(s);
    s.player.energy = 10;
    for (const id of ['gatherStone', 'gatherStone', 'stir']) {
      const card = s.hand.find((c) => c.defId === id);
      if (card) playCard(s, card.uid, 0);
    }
    endTurn(s);
    endTurn(s); // the witch brews Fireball
    expect(s.brewed).toEqual(['stoneskin', 'fireball']);
  });

  /** Wins a fight of this kind after brewing these. */
  const win = (run: RunState, type: MapNode['type'], brewed: string[]) => {
    placeAt(run, type);
    const { state } = startFight(run);
    state.brewed = brewed;
    for (const enemy of state.enemies) enemy.hp = 0;
    state.status = 'won';
    return finishFight(run, state);
  };

  it('offer random cards, and next to them two brews of the fight', () => {
    const run = createRun(1);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const { cardChoices, distillChoices = [] } = win(run, 'fight', ['fireball', 'steam', 'magma', 'mud']);
      expect(cardChoices).toHaveLength(REWARD_CHOICES);
      for (const id of cardChoices) expect([...REWARD_POOL, ...RARE_POOL]).toContain(id);
      expect(new Set(distillChoices.map((id) => distilledRecipe(id))).size).toBe(DISTILL_CHOICES);
      for (const id of distillChoices) seen.add(id);
    }
    expect(seen.size).toBe(8); // each of the four as a Flask and as an Essence
    expect(win(run, 'fight', []).distillChoices).toEqual([]);
  });

  it("don't offer a recipe that is already distilled into the deck", () => {
    const run = createRun(3);
    run.deck.push({ id: flaskId('fireball') });
    for (let i = 0; i < 20; i++) expect(distillChoices(run, ['fireball', 'mud']).map((id) => distilledRecipe(id))).toEqual(['mud']);
  });

  it('distilling adds the card for one distill', () => {
    const run = createRun(4);
    const rewards = win(run, 'fight', ['iceLance']);
    const [id = ''] = rewards.distillChoices ?? [];
    expect(distilledRecipe(id)).toBe('iceLance');
    expect(() => distill(run, rewards, flaskId('mud'))).toThrow();
    distill(run, rewards, id);
    expect(run.deck.at(-1)?.id).toBe(id);
    expect(run.distills).toBe(DISTILLS_PER_ACT - 1);
    run.distills = 0;
    expect(() => distill(run, rewards, id)).toThrow();
  });

  it('elites and new acts bring distills, up to a limit', () => {
    const run = createRun(5);
    expect(run.distills).toBe(DISTILLS_PER_ACT);
    run.distills = 0;
    win(run, 'fight', []);
    expect(run.distills).toBe(0);
    win(run, 'elite', []);
    expect(run.distills).toBe(1);
    startNextAct(run);
    expect(run.distills).toBe(1 + DISTILLS_PER_ACT);
    win(run, 'elite', []);
    expect(run.distills).toBe(MAX_DISTILLS);
  });

  it('a run saved before there were distills gets some', () => {
    const { distills: _, ...old } = createRun(6);
    const save = JSON.stringify({ ...makeRunSave(old as RunState, { name: 'map' }), version: 8 });
    expect(parseRunSave(save)?.run.distills).toBe(DISTILLS_PER_ACT);
  });
});

describe('deck diversity', () => {
  /** Non-starter cards in a finished run's deck. */
  const added = (run: RunState) => run.deck.slice(STARTER_DECK.length).map((c) => c.id);

  const measure = (distill: boolean) => {
    const decks = Array.from({ length: 60 }, (_, seed) => added(autoplayRun(seed + 1, { distill })));
    const withCards = decks.filter((d) => d.length > 0);
    const uniqueness = withCards.reduce((sum, d) => sum + new Set(d).size / d.length, 0) / withCards.length;
    let similarity = 0;
    let pairs = 0;
    for (let i = 0; i < withCards.length; i++) {
      for (let j = i + 1; j < withCards.length; j++) {
        const a = new Set(withCards[i]);
        const b = new Set(withCards[j]);
        const shared = [...a].filter((x) => b.has(x)).length;
        similarity += shared / new Set([...a, ...b]).size;
        pairs++;
      }
    }
    const distinctAcrossRuns = new Set(withCards.flat()).size;
    return { uniqueness, similarity: similarity / pairs, distinctAcrossRuns, avgAdded: withCards.flat().length / withCards.length };
  };

  it('distilling does not make decks less varied', () => {
    const without = measure(false);
    const withDistill = measure(true);
    console.log('diversity without distilling:', without);
    console.log('diversity with distilling:   ', withDistill);
    // Within a deck: about as many different cards per card added.
    expect(withDistill.uniqueness).toBeGreaterThanOrEqual(without.uniqueness * 0.95);
    // Across runs: decks are no more alike than before.
    expect(withDistill.similarity).toBeLessThanOrEqual(without.similarity * 1.05);
  });
});
