import { describe, expect, it } from 'vitest';
import { createCombat } from '../src/core/combat';
import { ACTS } from '../src/data/acts';
import { CARDS, getCard } from '../src/data/cards';
import { DISTILLED_CARDS } from '../src/data/distilled';
import { ENEMIES } from '../src/data/enemies';
import { CARD_ART_IDS, cardArt } from '../src/ui/art/cards';
import { ENEMY_ART_IDS, enemyArt } from '../src/ui/art/enemies';
import { cardInfo, combatInfo, runInfo } from '../src/ui/combatInfo';
import { nodeIcon } from '../src/ui/theme';

describe('pictures', () => {
  it('exist for every enemy and every card, and for nothing else', () => {
    expect([...ENEMY_ART_IDS].sort()).toEqual(Object.keys(ENEMIES).sort());
    expect([...CARD_ART_IDS].sort()).toEqual(Object.keys(CARDS).sort());
  });

  it('are all different, and whole', () => {
    const all = [...Object.keys(ENEMIES).map(enemyArt), ...Object.values({ ...CARDS, ...DISTILLED_CARDS }).map(cardArt)];
    expect(new Set(all).size).toBe(all.length);
    for (const picture of all) expect(picture).not.toMatch(/undefined|NaN/);
  });

  it("show each act's boss on its map", () => {
    for (const act of ACTS) expect(nodeIcon('boss', act.number)).toBe(enemyArt(act.encounters.boss[0]?.[0] ?? ''));
  });
});

describe('long-press explanations', () => {
  const { state } = createCombat({ seed: 1, playerHp: 80, playerMaxHp: 80, enemies: ['cinderImp'], deck: ['strike', 'defend'] });
  const at = (key: string) => combatInfo(state, key, { dataset: {} } as unknown as HTMLElement, () => true);

  it('cover every part of a fight', () => {
    for (const key of ['enemy:0', 'player', 'cauldron', 'weather', 'stance', 'potion:fireball', 'card:strike']) {
      expect(at(key)?.lines.length, key).toBeGreaterThan(0);
    }
    expect(at('nothing')).toBeNull();
  });

  it("say an enemy's next move in words", () => {
    expect(at('enemy:0')?.lines.join(' ')).toMatch(/Deals \d+ damage/);
  });

  it('explain the words a card uses, and only those', () => {
    expect(cardInfo(getCard('defend')).lines.join(' ')).toContain('Block soaks up damage');
    expect(cardInfo(getCard('strike')).lines.join(' ')).not.toContain('Block');
    expect(cardInfo(getCard('noonSun')).lines.join(' ')).toContain('stays for the whole fight');
  });

  it('work for cards and relics outside fights', () => {
    for (const id of Object.keys({ ...CARDS, ...DISTILLED_CARDS })) expect(runInfo(`card:${id}`)?.title, id).toBeTruthy();
    expect(runInfo('relic:barometer')?.lines[0]).toBeTruthy();
  });
});
