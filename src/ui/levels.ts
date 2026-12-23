import { LADDER_IDS, activeRules, type Levels } from '../data/levels';
import { t } from '../i18n';
import { esc } from './dom';
import { WEATHERS } from './theme';

/** The chosen levels as icons, e.g. "⛈️3 🌧️1"; empty when there are none. */
export function levelIcons(levels: Partial<Levels>): string {
  return LADDER_IDS.flatMap((id) => (levels[id] ? [`${WEATHERS[id].icon}${levels[id]}`] : [])).join(' ');
}

/** The panel listing every rule in force at these levels, on the map and in fights. */
export function renderLevelRules(levels: Levels): string {
  return `
    <span class="overlay" data-action="close">
      <span class="recipe-panel" role="dialog" aria-label="${esc(t('level.title'))}" data-action="none">
        <span class="recipe-header">
          <h2>${esc(t('level.title'))}</h2>
          <button class="text-button" data-action="close">${esc(t('common.close'))}</button>
        </span>
        <span class="recipe-rules">${levelIcons(levels)}</span>
        <span class="deck-scroll">
          <ul class="level-rules">
            ${activeRules(levels)
              .map((rule) => `<li class="on">${WEATHERS[rule.ladder].icon} ${esc(t(`level.rule.${rule.id}`, { n: rule.amount }))}</li>`)
              .join('')}
          </ul>
        </span>
      </span>
    </span>
  `;
}
