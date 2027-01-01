import type { CardDef, EnemyDef, EnemyMove, WeatherId } from '../core/types';
import { WEATHER_IDS } from '../core/weather';
import { ACTS, type ActDef } from '../data/acts';
import { CARDS, RARE_POOL, STARTER_DECK } from '../data/cards';
import { DISTILLED_CARDS } from '../data/distilled';
import { getEnemy } from '../data/enemies';
import { RECIPES } from '../data/recipes';
import { RELICS } from '../data/relics';
import { SKY_CARDS } from '../data/sky';
import { t, type MessageKey } from '../i18n';
import {
  actName,
  cardName,
  cardText,
  enemyName,
  moveName,
  recipeName,
  recipeText,
  relicName,
  relicText,
  skyName,
  skyText,
  weatherEffect,
  weatherName,
} from '../i18n/content';
import { cardArt } from './art/cards';
import { enemyArt } from './art/enemies';
import { moveIcons } from './combatInfo';
import { esc } from './dom';
import { playSfx } from './sound';
import { baseText } from './text';
import { CARD_KIND_COLORS, ELEMENTS, ENEMY_LOOKS, ICONS, NODE_ICONS, RELIC_ICONS, WEATHERS } from './theme';
import { setWeatherFx } from './weatherFx';

const TABS = {
  cards: 'codex.cards',
  relics: 'codex.relics',
  brews: 'codex.brews',
  enemies: 'codex.enemies',
  weather: 'codex.weather',
} as const satisfies Record<string, MessageKey>;
type Tab = keyof typeof TABS;

const GROUPS = {
  all: 'codex.all',
  starter: 'codex.starter',
  common: 'codex.common',
  rare: 'codex.rare',
  distilled: 'codex.distilled',
} as const satisfies Record<string, MessageKey>;
type Group = keyof typeof GROUPS;

/** Lasting cards made for one weather, which nothing in their effects says. */
const LASTING_WEATHER: Partial<Record<string, WeatherId>> = { thunderhead: 'storm', hearth: 'heatwave', risingTide: 'rain' };

/** The weathers a card brings or does more in. */
export function cardWeathers(def: CardDef): WeatherId[] {
  const own = [def.attuned?.weather, LASTING_WEATHER[def.id], ...def.effects.map((e) => (e.type === 'setWeather' ? e.weather : undefined))];
  return WEATHER_IDS.filter((w) => own.includes(w));
}

export function cardGroup(def: CardDef): Exclude<Group, 'all'> {
  if (def.id in DISTILLED_CARDS) return 'distilled';
  if (RARE_POOL.includes(def.id)) return 'rare';
  return STARTER_DECK.includes(def.id) ? 'starter' : 'common';
}

/** The cards a filter leaves, attacks first and cheap ones first. */
export function codexCards(group: Group, weather?: WeatherId): CardDef[] {
  const kinds = Object.keys(CARD_KIND_COLORS);
  return [...Object.values(CARDS), ...Object.values(DISTILLED_CARDS)]
    .filter((def) => (group === 'all' || cardGroup(def) === group) && (!weather || cardWeathers(def).includes(weather)))
    .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.cost - b.cost);
}

const TIERS = [
  { icon: NODE_ICONS.fight, label: 'node.fight', of: (act: ActDef) => [...act.encounters.easy, ...act.encounters.hard] },
  { icon: NODE_ICONS.elite, label: 'node.elite', of: (act: ActDef) => act.encounters.elite },
  { icon: NODE_ICONS.boss, label: 'node.boss', of: (act: ActDef) => act.encounters.boss },
] as const;

/** Every enemy a run can meet, by act and kind of fight; each is listed where it first appears. */
export function codexEnemies(): { act: number; icon: string; label: MessageKey; ids: string[] }[] {
  const seen = new Set<string>();
  return ACTS.flatMap((act) =>
    TIERS.map(({ icon, label, of }) => {
      const ids = [...new Set(of(act).flat())].filter((id) => !seen.has(id));
      for (const id of ids) seen.add(id);
      return { act: act.number, icon, label, ids };
    }),
  ).filter((section) => section.ids.length > 0);
}

const row = (icon: string, name: string, body: string, options: { before?: string; color?: string } = {}) => `
  <li ${options.color ? `style="--row-color: ${options.color}"` : ''}>
    ${options.before ?? ''}<span class="codex-icon">${icon}</span>
    <span class="recipe-body"><strong>${name}</strong> ${body}</span>
  </li>`;
const heading = (text: string) => `<li class="codex-heading">${text}</li>`;

function cardRow(def: CardDef): string {
  const rare = def.rarity === 'rare' ? ` ${ICONS.rare}` : '';
  return row(cardArt(def), esc(cardName(def)) + rare, esc(baseText({ effects: def.effects, text: cardText(def) })), {
    before: `<span class="codex-cost">${def.cost}</span>`,
    color: CARD_KIND_COLORS[def.kind],
  });
}

/** What a move does without any weather, and what its own weather or a player in the open adds. */
function moveLine(move: EnemyMove): string {
  const extra = [
    move.exposedBonus ? `${ICONS.hunter} +${move.exposedBonus}` : '',
    move.attuned?.damage ? `${WEATHERS[move.attuned.weather].icon} ${ICONS.attack} +${move.attuned.damage}` : '',
    move.attuned?.block ? `${WEATHERS[move.attuned.weather].icon} ${ICONS.block} +${move.attuned.block}` : '',
    ...(move.addSky ?? []).map((id) => `${ICONS.sky} ${esc(skyName(id))}`),
  ].filter(Boolean);
  const icons = moveIcons(move, move.damage ?? 0, move.block ?? 0, false).join(' ');
  return `<span class="codex-move">${esc(moveName(move.name))} ${icons}${extra.length ? ` (${extra.join(', ')})` : ''}</span>`;
}

function enemyRow(def: EnemyDef): string {
  const traits = [
    ...(def.weathered ?? []).map((w) => WEATHERS[w].icon),
    def.sheltered ? ICONS.cover : '',
    def.cauldron ? `${ICONS.cauldron}${def.cauldron.size} ${def.cauldron.gathers.map((e) => ELEMENTS[e].icon).join('')}` : '',
  ].filter(Boolean);
  const phase2 = def.phase2
    ? `<span class="codex-move"><strong>${esc(t('codex.phase2', { n: Math.round(def.phase2.below * 100) }))}</strong></span>${def.phase2.moves.map(moveLine).join('')}`
    : '';
  const look = ENEMY_LOOKS[def.id];
  return row(enemyArt(def.id), esc(enemyName(def.id)), `${ICONS.hp} ${def.maxHp} ${traits.join(' ')}${def.moves.map(moveLine).join('')}${phase2}`, {
    ...(look ? { color: look.color } : {}),
  });
}

/** Everything in the game, to look things up. Nothing is hidden (unlike the Grimoire, which fills up as you brew). */
export function showCodex(root: HTMLElement, onBack: () => void): void {
  setWeatherFx(null);
  let tab: Tab = 'cards';
  let group: Group = 'all';
  let weather: WeatherId | undefined;
  let entering = true;

  const rows = (): string[] => {
    switch (tab) {
      case 'cards':
        return codexCards(group, weather).map(cardRow);
      case 'relics':
        return Object.values(RELICS).map((r) =>
          row(RELIC_ICONS[r.id] ?? '', `${esc(relicName(r.id))}${r.boss ? ` ${ICONS.crown}` : ''}`, `${esc(relicText(r.id))}${r.boss ? ` (${esc(t('codex.bossRelic'))})` : ''}`),
        );
      case 'brews':
        return RECIPES.map((r) => row(r.elements.map((e) => ELEMENTS[e].icon).join(''), esc(recipeName(r.id)), esc(baseText({ effects: r.effects, text: recipeText(r.id) }))));
      case 'enemies':
        return codexEnemies().flatMap(({ act, icon, label, ids }) => [
          heading(`${icon} ${esc(actName(act))} · ${esc(t(label))}`),
          ...ids.map((id) => enemyRow(getEnemy(id))),
        ]);
      case 'weather':
        return [
          ...WEATHER_IDS.map((w) => row(WEATHERS[w].icon, esc(weatherName(w)), esc(weatherEffect(w)), { color: WEATHERS[w].color })),
          heading(`${ICONS.sky} ${esc(t('run.sky'))}`),
          ...Object.values(SKY_CARDS).map((c) => row(WEATHERS[c.weather].icon, esc(skyName(c.id)), esc(skyText(c.id)), { color: WEATHERS[c.weather].color })),
        ];
    }
  };

  const choice = (selected: boolean, attrs: string, label: string, name = label) =>
    `<button class="choice-button ${selected ? 'selected' : ''}" ${attrs} aria-pressed="${selected}" aria-label="${esc(name)}">${esc(label)}</button>`;

  const render = () => {
    const list = rows();
    const count = list.filter((html) => !html.includes('codex-heading')).length;
    root.innerHTML = `
      <main class="screen codex ${entering ? 'enter' : ''}">
        <h2>${ICONS.codex} ${esc(t('title.codex'))}</h2>
        <span class="choice-row">
          ${(Object.keys(TABS) as Tab[]).map((id) => choice(id === tab, `data-tab="${id}"`, t(TABS[id]))).join('')}
        </span>
        ${
          tab === 'cards'
            ? `<span class="choice-row">
                ${(Object.keys(GROUPS) as Group[]).map((id) => choice(id === group, `data-group="${id}"`, t(GROUPS[id]))).join('')}
              </span>
              <span class="choice-row">
                ${WEATHER_IDS.map((w) => choice(w === weather, `data-weather="${w}"`, WEATHERS[w].icon, weatherName(w))).join('')}
              </span>`
            : ''
        }
        <small class="muted">${esc(t('codex.count', { n: count }))}</small>
        <ul class="codex-list">${list.join('')}</ul>
        <button class="primary-button" data-action="back">${esc(t('common.back'))}</button>
      </main>
    `;
    entering = false;
  };

  root.onclick = (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-tab],[data-group],[data-weather],[data-action]');
    if (!el) return;
    playSfx('tap');
    if (el.dataset.action === 'back') return onBack();
    if (el.dataset.tab) tab = el.dataset.tab as Tab;
    if (el.dataset.group) group = el.dataset.group as Group;
    // Tapping the chosen weather again shows every card.
    if (el.dataset.weather) weather = el.dataset.weather === weather ? undefined : (el.dataset.weather as WeatherId);
    render();
  };
  render();
}
