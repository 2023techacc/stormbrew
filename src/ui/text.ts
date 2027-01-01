import { WEAK_MULTIPLIER } from '../core/combat';
import type { CardDef, CombatState, Effect, WeatherId } from '../core/types';
import { modifyDamage } from '../core/weather';
import { getRecipe } from '../data/recipes';
import { cardText, recipeText } from '../i18n/content';
import { esc } from './dom';

/** Card or recipe text with `{damage}` filled in with its base damage (no weather, e.g. outside fights). */
export function baseText(item: { effects: readonly Effect[]; text: string }): string {
  const damage = item.effects.find((e) => e.type === 'damage');
  return item.text.replace('{damage}', damage?.type === 'damage' ? String(damage.amount) : '');
}

export interface HasText {
  effects: readonly Effect[];
  text: string;
  /** How much less its damage is than its effects say. */
  less?: number | undefined;
}

/** A card's effects with its text in the current language. */
export function cardItem(def: CardDef): HasText {
  return { effects: def.effects, text: cardText(def) };
}

/** A recipe's effects with its text in the current language. */
export function recipeItem(id: string): HasText {
  return { effects: getRecipe(id).effects, text: recipeText(id) };
}

/** The same for brewing it now, when a weather level may have watered it down. */
export function brewItem(id: string, state: CombatState): HasText {
  return { ...recipeItem(id), less: state.rules?.brewDamage };
}

/** The damage of the first damage effect, before and after weather and the player's Weak. */
function damageNumbers(item: HasText, weather: WeatherId, weak = false): { base: number; now: number } | null {
  const effect = item.effects.find((e) => e.type === 'damage');
  if (!effect || effect.type !== 'damage') return null;
  const modified = modifyDamage(Math.max(0, effect.amount - (item.less ?? 0)), effect.element, weather);
  return { base: effect.amount, now: weak ? Math.floor(modified * WEAK_MULTIPLIER) : modified };
}

/** Card or recipe text with `{damage}` filled in. */
export function plainText(item: HasText, weather: WeatherId, weak = false): string {
  return item.text.replace('{damage}', String(damageNumbers(item, weather, weak)?.now ?? ''));
}

/** Like plainText, as HTML, with damage changed by weather or Weak highlighted. */
export function richText(item: HasText, weather: WeatherId, weak = false): string {
  const damage = damageNumbers(item, weather, weak);
  if (!damage || !item.text.includes('{damage}')) return esc(plainText(item, weather, weak));
  const [before = '', after = ''] = esc(item.text).split('{damage}');
  const change = damage.now > damage.base ? 'buffed' : damage.now < damage.base ? 'nerfed' : '';
  return `${before}<span class="${change}">${damage.now}</span>${after}`;
}
