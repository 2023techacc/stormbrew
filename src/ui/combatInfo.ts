import { WEATHER_ELEMENTS, findBrew } from '../core/brewing';
import {
  SHATTER_MULTIPLIER,
  cardCost,
  currentIntent,
  enemyAttackDamage,
  enemyBrewPreview,
  enemyMoveBlock,
  hasRelic,
  isSheltered,
  isWeathered,
  lastingCount,
  shatterPreview,
} from '../core/combat';
import type { CardDef, CardInstance, CombatState, Combatant, ElementId, EnemyMove, EnemyState, LastingId, WeatherId } from '../core/types';
import { MIN_BROUGHT_TURNS, WEATHER_IDS, turnsUntilChange } from '../core/weather';
import { getCard } from '../data/cards';
import { getEnemy } from '../data/enemies';
import { getSkyCard } from '../data/sky';
import { t } from '../i18n';
import { cardName, elementName, enemyName, moveName, recipeName, relicName, relicText, skyName, weatherEffect, weatherName } from '../i18n/content';
import { cardArt } from './art/cards';
import { enemyArt } from './art/enemies';
import { esc } from './dom';
import type { Info } from './hold';
import { brewItem, cardItem, plainText, recipeItem, richText } from './text';
import { CARD_KIND_COLORS, ELEMENTS, ENEMY_LOOKS, ICONS, RELIC_ICONS, WEATHERS } from './theme';

/** An enemy's move as icons and numbers. */
export function moveIcons(move: EnemyMove, damage: number, block: number, exposed: boolean, statusExtra = 0): string[] {
  const hits = (move.hits ?? 1) > 1 ? `×${move.hits}` : '';
  return [
    move.weather ? WEATHERS[move.weather].icon : '',
    move.shatter ? `${ICONS.shatter}${ICONS.block}×${SHATTER_MULTIPLIER}` : '',
    move.damage ? `${ICONS.attack} ${damage}${hits}${move.element === 'fire' ? ICONS.burn : ''}${exposed && move.exposedBonus ? ICONS.hunter : ''}` : '',
    block ? `${ICONS.block} ${block}` : '',
    move.heal ? `${ICONS.heal} ${move.heal}` : '',
    move.status ? `${ICONS[move.status.status]} ${move.status.amount + statusExtra}` : '',
    move.stealElement ? ICONS.steal : '',
  ].filter(Boolean);
}

/** What standing out (or taking cover) means in the current weather. */
export function describeExposure(state: CombatState): string {
  const weather = state.weather.current;
  const element = WEATHER_ELEMENTS[weather];
  if (!state.player.exposed) return `${ICONS.cover} ${t('exposure.cover')}`;
  if (!element) return t('exposure.outClear', { weather: weatherName(weather) });
  const harm = weather === 'storm' ? ` ${t('exposure.lightning')}` : weather === 'heatwave' ? ` ${t('exposure.burn')}` : '';
  const out = t('exposure.out', { weather: weatherName(weather), icon: ELEMENTS[element].icon, element: elementName(element) });
  return out + harm;
}

/** What isn't in the forecast bar itself, which shows what the weather does. */
export function describeForecast(state: CombatState): string {
  const next = state.weather.forecast[0];
  const turns = turnsUntilChange(state.weather, state.turn);
  const change = hasRelic(state, 'skyAnchor')
    ? `${ICONS.anchor} ${t('forecast.anchoredLong')} `
    : next
      ? `${turns === 1 ? t('forecast.next1', { sky: describeSkyCard(next) }) : t('forecast.next', { sky: describeSkyCard(next), n: turns })} ${t('forecast.beat', { n: MIN_BROUGHT_TURNS })} `
      : '';
  return `${change}${describeExposure(state)} ${ICONS.sky} ${t('forecast.sky', { summary: summarizeSky(state.weather.skyDeck) })}`;
}

/** "Monsoon (Rain, 5 turns)" or just "Storm" for a basic card. */
export function describeSkyCard(id: string): string {
  const card = getSkyCard(id);
  const name = skyName(id);
  const weather = weatherName(card.weather);
  return name === weather ? weather : t('sky.cardDetail', { name, weather, turns: card.turns });
}

/** "2 Storm, 1 Rain, …" */
export function summarizeSky(sky: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const id of sky) counts.set(skyName(id), (counts.get(skyName(id)) ?? 0) + 1);
  return [...counts].map(([name, n]) => t('sky.count', { n, name })).join(t('list.sep'));
}

// ---------- What a long press explains (see hold.ts) ----------

/** What the words on a card mean, for those it uses. */
function glossary(def: CardDef): string[] {
  // Its effects can be nested (weather bonuses, both steps of a brew), so look at all of them at once.
  const all = JSON.stringify([def.effects, def.attuned ?? null]);
  return [
    all.includes('"block"') ? `${ICONS.block} ${esc(t('info.blockRule'))}` : '',
    all.includes('"burn"') ? `${ICONS.burn} ${esc(t('info.burnRule'))}` : '',
    all.includes('"weak"') ? `${ICONS.weak} ${esc(t('info.weakRule'))}` : '',
    def.kind === 'power' ? `${ICONS.lasting} ${esc(t('info.lastingRule'))}` : '',
  ].filter(Boolean);
}

/** A card, large, with its words explained. In a fight the numbers are today's. */
export function cardInfo(def: CardDef, fight?: { state: CombatState; card?: CardInstance | undefined }): Info {
  const weather = fight?.state.weather.current ?? 'clear';
  const cost = fight?.card ? cardCost(fight.card, weather) : def.cost;
  const card = fight?.card;
  return {
    title: cardName(def),
    art: cardArt(def),
    color: CARD_KIND_COLORS[def.kind],
    lines: [
      `<strong>${ICONS.energy} ${cost}</strong>${def.rarity === 'rare' ? ` · ${ICONS.rare} ${esc(t('card.rare'))}` : ''}`,
      richText(cardItem(def), weather, !!fight?.state.player.statuses.weak),
      card?.infusion ? `${esc(t('card.infused'))}${esc(t('common.colon'))}${esc(t('card.addElement', { icon: ELEMENTS[card.infusion].icon }))}` : '',
      card?.tuned ? `${ICONS.tuned} ${esc(t('card.tuned'))}` : '',
      ...glossary(def),
    ].filter(Boolean),
  };
}

export function relicInfo(id: string): Info {
  return { title: `${RELIC_ICONS[id] ?? ''} ${relicName(id)}`, lines: [esc(relicText(id))] };
}

const potionInfo = (id: string, weather: WeatherId): Info => ({
  title: `${ICONS.potion} ${recipeName(id)}`,
  lines: [esc(plainText(recipeItem(id), weather))],
});

/** The next move in words: what the icons over an enemy's head stand for. */
function moveLines(state: CombatState, enemy: EnemyState, known: (recipeId: string) => boolean): string[] {
  const move = currentIntent(enemy);
  const weather = move.weather ?? state.weather.current;
  const damage = enemyAttackDamage(enemy, move, weather, state.player.exposed);
  const block = enemyMoveBlock(move, weather);
  const brew = enemyBrewPreview(enemy);
  const brewDamage = brew?.effects.find((e) => e.type === 'damage');
  const say = (icon: string, text: string) => `${icon} ${esc(text)}`;
  return [
    move.weather ? say(WEATHERS[move.weather].icon, t('info.weather', { weather: weatherName(move.weather) })) : '',
    move.damage
      ? say(ICONS.attack, (move.hits ?? 1) > 1 ? t('info.attackHits', { n: damage, hits: move.hits ?? 1 }) : t('info.attack', { n: damage }))
      : '',
    move.damage && move.element === 'fire' ? say(ELEMENTS.fire.icon, t('info.fire')) : '',
    move.shatter ? say(ICONS.shatter, t('combat.shatter', { n: SHATTER_MULTIPLIER, hp: shatterPreview(state, move, damage) })) : '',
    block ? say(ICONS.block, t('info.gainsBlock', { n: block })) : '',
    move.heal ? say(ICONS.heal, t('info.heals', { n: move.heal })) : '',
    move.status
      ? say(ICONS[move.status.status], t(move.status.status === 'burn' ? 'info.givesBurn' : 'info.givesWeak', { n: move.status.amount + (state.rules?.statusExtra ?? 0) }))
      : '',
    move.stealElement ? say(ICONS.steal, t('info.steals')) : '',
    move.addSky?.length ? say(ICONS.sky, t('info.addsSky', { cards: move.addSky.map(skyName).join(t('list.sep')) })) : '',
    brew ? say(ICONS.cauldron, t('combat.enemyBrews', { name: known(brew.id) ? recipeName(brew.id) : '???' })) : '',
    brewDamage?.type === 'damage'
      ? say(ICONS.cauldron, t('info.attack', { n: enemyAttackDamage(enemy, { name: 'brew', damage: brewDamage.amount, element: brewDamage.element }, weather) }))
      : '',
  ].filter(Boolean);
}

/** Block, Burn and Weak on someone. */
function statusLines(unit: Combatant): string[] {
  const { burn = 0, weak = 0 } = unit.statuses;
  return [
    unit.block > 0 ? `${ICONS.block} ${unit.block} · ${esc(t('info.blockRule'))}` : '',
    burn > 0 ? `${ICONS.burn} ${esc(t('combat.burnTitle', { n: burn }))}` : '',
    weak > 0 ? `${ICONS.weak} ${esc(weak === 1 ? t('combat.weakTitle1') : t('combat.weakTitle', { n: weak }))}` : '',
  ].filter(Boolean);
}

function enemyInfo(state: CombatState, enemy: EnemyState, known: (recipeId: string) => boolean): Info {
  const def = getEnemy(enemy.defId);
  const weathered = WEATHER_IDS.filter((w) => isWeathered(enemy, w));
  const hunter = [...def.moves, ...(def.phase2?.moves ?? [])].some((m) => m.exposedBonus);
  return {
    title: enemyName(enemy.defId),
    art: enemyArt(enemy.defId),
    color: ENEMY_LOOKS[enemy.defId]?.color ?? '#888',
    lines: [
      `${ICONS.hp} ${enemy.hp}/${enemy.maxHp}`,
      `<strong>${esc(t('combat.nextMove', { move: moveName(currentIntent(enemy).name) }))}</strong>`,
      ...moveLines(state, enemy, known),
      ...statusLines(enemy),
      weathered.length ? `${weathered.map((w) => WEATHERS[w].icon).join('')} ${esc(t('combat.weathered', { weathers: weathered.map(weatherName).join(t('list.sep')) }))}` : '',
      isSheltered(enemy) ? `${ICONS.cover} ${esc(t('combat.sheltered'))}` : '',
      hunter ? `${ICONS.hunter} ${esc(t('combat.hunter'))}` : '',
    ].filter(Boolean),
  };
}

function playerInfo(state: CombatState): Info {
  const { player } = state;
  const lasting = (Object.keys(state.lasting) as LastingId[]).filter((id) => lastingCount(state, id) > 0).map(getCard);
  return {
    title: t('combat.you'),
    lines: [
      `${ICONS.hp} ${player.hp}/${player.maxHp} · ${ICONS.energy} ${player.energy}/${player.maxEnergy}`,
      ...statusLines(player),
      ...lasting.map((def) => `${ICONS.lasting} <strong>${esc(cardName(def))}</strong>${esc(t('common.colon'))}${richText(cardItem(def), state.weather.current)}`),
      ...state.relics.map((id) => `${RELIC_ICONS[id] ?? ''} <strong>${esc(relicName(id))}</strong>${esc(t('common.colon'))}${esc(relicText(id))}`),
    ],
  };
}

function cauldronInfo(state: CombatState, known: (recipeId: string) => boolean): Info {
  const brew = state.cauldron.length > 0 ? findBrew(state.cauldron).recipe : undefined;
  const text = brew && (known(brew.id) ? `<strong>${esc(recipeName(brew.id))}</strong> · ${richText(brewItem(brew.id, state), state.weather.current)}` : '<strong>???</strong>');
  return {
    title: `${ICONS.cauldron} ${state.cauldron.length}/${state.cauldronSlots}`,
    lines: [
      state.cauldron.map((e: ElementId) => `${ELEMENTS[e].icon} ${esc(elementName(e))}`).join(' · '),
      text ? `${esc(t('cauldron.stirNow'))} ${text}` : '',
      esc(t('guide.cauldron')),
    ].filter(Boolean),
  };
}

/** Explains a part of the fight's screen, by its `data-info` key. */
export function combatInfo(state: CombatState, key: string, el: HTMLElement, known: (recipeId: string) => boolean): Info | null {
  const [kind = '', id = ''] = key.split(':');
  const weather = state.weather.current;
  switch (kind) {
    case 'card': {
      const card = state.hand.find((c) => c.uid === Number(el.dataset.uid));
      return cardInfo(getCard(id), { state, card });
    }
    case 'enemy': {
      const enemy = state.enemies[Number(id)];
      return enemy ? enemyInfo(state, enemy, known) : null;
    }
    case 'player':
      return playerInfo(state);
    case 'potion':
      return potionInfo(id, weather);
    case 'cauldron':
      return cauldronInfo(state, known);
    case 'weather':
      return {
        title: `${WEATHERS[weather].icon} ${skyName(state.weather.currentCard)}`,
        lines: [esc(weatherEffect(weather)), esc(describeForecast(state))],
      };
    case 'stance':
      return {
        title: t(state.player.exposed ? 'combat.out' : 'combat.cover'),
        lines: [esc(describeExposure(state)), esc(t('guide.out'))],
      };
    default:
      return null;
  }
}

/** Explains cards, relics and potions outside fights. */
export function runInfo(key: string): Info | null {
  const [kind = '', id = ''] = key.split(':');
  if (kind === 'card') return cardInfo(getCard(id));
  if (kind === 'relic') return relicInfo(id);
  return kind === 'potion' ? potionInfo(id, 'clear') : null;
}
