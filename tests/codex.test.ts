import { describe, expect, it } from 'vitest';
import { CARDS, getCard } from '../src/data/cards';
import { DISTILLED_CARDS } from '../src/data/distilled';
import { ENEMIES } from '../src/data/enemies';
import { cardGroup, cardWeathers, codexCards, codexEnemies } from '../src/ui/codexView';

describe('the codex', () => {
  it('shows every card, each in one group', () => {
    const all = codexCards('all');
    expect(all).toHaveLength(Object.keys(CARDS).length + Object.keys(DISTILLED_CARDS).length);
    const groups = (['starter', 'common', 'rare', 'distilled'] as const).flatMap((group) => codexCards(group));
    expect(groups.map((c) => c.id).sort()).toEqual(all.map((c) => c.id).sort());
    expect(cardGroup(getCard('strike'))).toBe('starter');
    expect(cardGroup(getCard('hearth'))).toBe('rare');
  });

  it('knows which weather a card is for', () => {
    expect(cardWeathers(getCard('kindle'))).toEqual(['heatwave']); // brings it
    expect(cardWeathers(getCard('staticShock'))).toEqual(['storm']); // Attuned
    expect(cardWeathers(getCard('thunderhead'))).toEqual(['storm']); // Lasting
    expect(cardWeathers(getCard('strike'))).toEqual([]);
    expect(codexCards('all', 'storm')).toContain(getCard('callLightning'));
  });

  it('lists every enemy once, except the training dummy', () => {
    const ids = codexEnemies().flatMap((section) => section.ids);
    expect(ids.sort()).toEqual(Object.keys(ENEMIES).filter((id) => id !== 'trainingDummy').sort());
  });
});
