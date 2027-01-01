import { Capacitor } from '@capacitor/core';
import { isKnown, type Grimoire } from '../core/grimoire';
import type { Records } from '../core/records';
import type { ElementId, WeatherId } from '../core/types';
import { RECIPES, getRecipe } from '../data/recipes';
import { LADDERS, LADDER_IDS, maxLevel, type LadderId, type Levels } from '../data/levels';
import { LANGUAGES, getLanguage, langTag, t, type Lang } from '../i18n';
import { elementName, recipeName, recipeText, weatherName } from '../i18n/content';
import { esc } from './dom';
import { buzz } from './haptics';
import { levelIcons } from './levels';
import { TOGGLES, type Settings, type Toggle } from './settings';
import { playSfx } from './sound';
import { baseText } from './text';
import { ELEMENTS, ICONS, WEATHERS, type Look } from './theme';
import { setWeatherFx } from './weatherFx';

/** A weather or element on the title screen; `i` staggers their gentle bobbing. */
const chip = (look: Look, name: string, i: number) =>
  `<span class="chip" style="--chip-color: ${look.color}; --i: ${i}" title="${esc(name)}">${look.icon}</span>`;

export interface TitleActions {
  /** Present when there is a saved run to continue. */
  onContinue?: () => void;
  onNewRun: () => void;
  onSandbox: () => void;
  onGrimoire: () => void;
  onCodex: () => void;
  onRecords: () => void;
  onSettings: () => void;
}

export function showTitle(root: HTMLElement, actions: TitleActions): void {
  setWeatherFx(null);
  let confirmNewRun = false;
  let entering = true;
  const render = () => {
    root.innerHTML = `
      <main class="title-screen ${entering ? 'enter' : ''}">
        <header>
          <h1>Stormbrew</h1>
          <p class="tagline">${esc(t('title.tagline'))}</p>
        </header>
        <section class="row" aria-label="${esc(t('title.weathers'))}">
          ${(Object.keys(WEATHERS) as WeatherId[]).map((w, i) => chip(WEATHERS[w], weatherName(w), i)).join('')}
        </section>
        <section class="row" aria-label="${esc(t('title.elements'))}">
          ${(Object.keys(ELEMENTS) as ElementId[]).map((e, i) => chip(ELEMENTS[e], elementName(e), i + 2)).join('')}
        </section>
        <span class="title-buttons">
          ${actions.onContinue ? `<button class="primary-button" data-action="continue">${esc(t('title.continue'))}</button>` : ''}
          <button class="${actions.onContinue ? 'secondary-button' : 'primary-button'}" data-action="new-run">
            ${esc(t(confirmNewRun ? 'title.confirmNewRun' : 'title.newRun'))}
          </button>
          <span class="title-pair">
            <button class="secondary-button" data-action="grimoire">${ICONS.grimoire} ${esc(t('title.grimoire'))}</button>
            <button class="secondary-button" data-action="codex">${ICONS.codex} ${esc(t('title.codex'))}</button>
          </span>
          <span class="title-row">
            <button class="text-button" data-action="sandbox">${esc(t('title.sandbox'))}</button>
            <button class="text-button" data-action="records">${ICONS.records} ${esc(t('title.records'))}</button>
            <button class="text-button" data-action="settings">${ICONS.settings} ${esc(t('title.settings'))}</button>
          </span>
        </span>
        <footer>v${esc(__APP_VERSION__)} · ${esc(Capacitor.getPlatform())}</footer>
      </main>
    `;
    entering = false;
  };
  root.onclick = (event) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action) playSfx('tap');
    if (action === 'continue') actions.onContinue?.();
    else if (action === 'new-run') {
      // Starting over deletes the saved run, so ask for a second tap first.
      if (actions.onContinue && !confirmNewRun) {
        confirmNewRun = true;
        render();
      } else actions.onNewRun();
    } else if (action === 'sandbox') actions.onSandbox();
    else if (action === 'grimoire') actions.onGrimoire();
    else if (action === 'codex') actions.onCodex();
    else if (action === 'records') actions.onRecords();
    else if (action === 'settings') actions.onSettings();
  };
  render();
}

/** The recipes discovered so far, kept between runs. */
export function showGrimoire(root: HTMLElement, grimoire: Grimoire, onBack: () => void): void {
  setWeatherFx(null);
  const known = RECIPES.filter((r) => isKnown(grimoire, r.id));
  root.innerHTML = `
    <main class="screen enter">
      <h2>${ICONS.grimoire} ${esc(t('grimoire.title'))}</h2>
      <p class="muted">${esc(t('grimoire.progress', { known: known.length, total: RECIPES.length }))}</p>
      <ul class="recipe-list grimoire-list">
        ${RECIPES.map((r) =>
          isKnown(grimoire, r.id)
            ? `<li class="recipe"><span class="recipe-elements">${r.elements.map((e) => ELEMENTS[e].icon).join('')}</span>
                <span class="recipe-body"><strong>${esc(recipeName(r.id))}</strong> ${esc(
                  baseText({ effects: getRecipe(r.id).effects, text: recipeText(r.id) }),
                )}</span></li>`
            : `<li class="recipe unknown"><span class="recipe-elements">${r.elements.map(() => '❔').join('')}</span>
                <span class="recipe-body"><strong>???</strong></span></li>`,
        ).join('')}
      </ul>
      <button class="primary-button" data-action="back">${esc(t('common.back'))}</button>
    </main>
  `;
  root.onclick = (event) => {
    if (!(event.target as HTMLElement).closest('[data-action="back"]')) return;
    playSfx('tap');
    onBack();
  };
}

/** How the finished runs went, kept between runs. */
export function showRecords(root: HTMLElement, records: Records, onBack: () => void): void {
  setWeatherFx(null);
  const stat = (label: string, value: string | number) =>
    `<span class="record"><strong>${esc(value)}</strong><small>${esc(label)}</small></span>`;
  const date = new Intl.DateTimeFormat(langTag(getLanguage()), { month: 'short', day: 'numeric' });
  root.innerHTML = `
    <main class="screen enter">
      <h2>${ICONS.records} ${esc(t('records.title'))}</h2>
      <section class="record-grid">
        ${stat(t('records.runs'), records.runs)}
        ${stat(t('records.wins'), records.wins)}
        ${stat(t('records.bestFloor'), records.bestFloor || '–')}
        ${stat(t('records.fights'), records.fightsWon)}
        <span class="record wide">
          <strong>${LADDER_IDS.map((id) => `<span>${WEATHERS[id].icon} ${records.best?.[id] ?? '–'}</span>`).join('')}</strong>
          <small>${esc(t('records.best'))}</small>
        </span>
      </section>
      ${
        records.recent.length
          ? `<h3 class="records-heading">${esc(t('records.recent'))}</h3>
            <ul class="run-list">
              ${records.recent
                .map(
                  (r) => `<li>
                    <span>${r.won ? ICONS.won : ICONS.lost} ${esc(r.won ? t('records.won') : t('records.floor', { floor: r.floor }))}</span>
                    <span class="muted">${levelIcons(r.levels)} <span class="run-date">${esc(date.format(r.endedAt))}</span></span>
                  </li>`,
                )
                .join('')}
            </ul>`
          : `<p class="muted">${esc(t('records.none'))}</p>`
      }
      <button class="primary-button" data-action="back">${esc(t('common.back'))}</button>
    </main>
  `;
  root.onclick = (event) => {
    if (!(event.target as HTMLElement).closest('[data-action="back"]')) return;
    playSfx('tap');
    onBack();
  };
}

export interface LevelPickerActions {
  /** The highest level that can be chosen on each ladder. */
  unlocked: Levels;
  selected: Levels;
  onStart: (levels: Levels) => void;
  onBack: () => void;
}

/** Before a new run, once a run has been won: how hard the climb will be. Each weather has its own level. */
export function showLevelPicker(root: HTMLElement, actions: LevelPickerActions): void {
  setWeatherFx(null);
  const levels = { ...actions.selected };
  let open: LadderId = 'storm';
  let entering = true;
  const render = () => {
    const level = levels[open];
    const unlocked = actions.unlocked[open];
    const weather = weatherName(open);
    const step = (by: number, sign: string, label: string, possible: boolean) =>
      `<button class="choice-button step" data-step="${by}" aria-label="${esc(label)}" ${possible ? '' : 'disabled'}>${sign}</button>`;
    const next = unlocked < maxLevel(open) ? t('level.unlockHint', { weather, n: unlocked }) : t('level.allUnlocked', { weather });
    root.innerHTML = `
      <main class="screen level-picker ${entering ? 'enter' : ''}">
        <h2>${esc(t('level.title'))}</h2>
        <p class="muted small">${esc(t('level.note'))}</p>
        <section class="ladders">
          ${LADDER_IDS.map(
            (id) => `<button class="choice-button ladder ${id === open ? 'selected' : ''} ${levels[id] > 0 ? 'raised' : ''}"
              data-ladder="${id}" aria-pressed="${id === open}" aria-label="${esc(`${weatherName(id)} ${levels[id]}`)}">
              ${WEATHERS[id].icon} <strong>${levels[id]}</strong></button>`,
          ).join('')}
        </section>
        <span class="level-stepper">
          ${step(-1, '−', t('level.lower'), level > 0)}
          <strong aria-live="polite">${esc(weather)} ${level}</strong>
          ${step(1, '+', t('level.higher'), level < unlocked)}
        </span>
        <ol class="level-rules">
          ${LADDERS[open]
            .map(
              (rule, i) => `<li class="${i < level ? 'on' : ''}"><b>${i + 1}</b> ${
                i >= unlocked ? '🔒' : esc(t(`level.rule.${rule.id}`, { n: rule.amount }))
              }</li>`,
            )
            .join('')}
        </ol>
        <p class="muted small">${esc(next)}</p>
        <span class="button-row">
          <button class="text-button" data-action="back">${esc(t('common.back'))}</button>
          <button class="primary-button" data-action="start">${esc(t('level.start'))}</button>
        </span>
      </main>
    `;
    [...root.querySelectorAll('.level-rules .on')].at(-1)?.scrollIntoView({ block: 'nearest' });
    entering = false;
  };
  root.onclick = (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-ladder],[data-step],[data-action]');
    if (!el) return;
    playSfx('tap');
    if (el.dataset.action === 'start') return actions.onStart(levels);
    if (el.dataset.action === 'back') return actions.onBack();
    if (el.dataset.ladder) open = el.dataset.ladder as LadderId;
    else levels[open] = Math.max(0, Math.min(actions.unlocked[open], levels[open] + Number(el.dataset.step)));
    render();
  };
  render();
}

export interface SettingsActions {
  settings: Settings;
  onLanguage: (lang: Lang) => void;
  onToggle: (key: Toggle, on: boolean) => void;
  /** Whether the next fight will start with the guide, and asking for that. */
  guideDue: () => boolean;
  onGuide: () => void;
  onBack: () => void;
}

const TOGGLE_LABELS = { sound: 'settings.sound', vibration: 'settings.vibration', effects: 'settings.effects' } as const;
const TOGGLE_ICONS: Record<Toggle, string> = { sound: '🔊', vibration: '📳', effects: '🌦️' };

/** Settings: language, sound, vibration and weather effects. Changes apply right away. */
export function showSettings(root: HTMLElement, actions: SettingsActions): void {
  setWeatherFx(null);
  const { settings } = actions;
  const choice = (selected: boolean, attrs: string, label: string, lang?: string) =>
    `<button class="choice-button ${selected ? 'selected' : ''}" ${attrs} aria-pressed="${selected}" ${lang ? `lang="${lang}"` : ''}>${esc(label)}</button>`;
  let entering = true;
  const render = () => {
    root.innerHTML = `
      <main class="screen ${entering ? 'enter' : ''}">
        <h2>${ICONS.settings} ${esc(t('settings.title'))}</h2>
        <section class="settings-group" aria-label="${esc(t('settings.language'))}">
          <h3>${esc(t('settings.language'))}</h3>
          <span class="choice-row languages">
            ${LANGUAGES.map((l) => choice(l.id === getLanguage(), `data-lang="${l.id}"`, l.name, l.tag)).join('')}
          </span>
        </section>
        ${TOGGLES.map(
          (key) => `
          <section class="settings-group" aria-label="${esc(t(TOGGLE_LABELS[key]))}">
            <h3>${TOGGLE_ICONS[key]} ${esc(t(TOGGLE_LABELS[key]))}</h3>
            <span class="choice-row">
              ${choice(settings[key], `data-toggle="${key}" data-on="1"`, t('settings.on'))}
              ${choice(!settings[key], `data-toggle="${key}" data-on="0"`, t('settings.off'))}
            </span>
          </section>`,
        ).join('')}
        <section class="settings-group" aria-label="${esc(t('settings.guide'))}">
          <h3>${ICONS.guide} ${esc(t('settings.guide'))}</h3>
          <span class="choice-row">
            ${choice(actions.guideDue(), 'data-action="guide"', t(actions.guideDue() ? 'settings.guideSet' : 'settings.guideAgain'))}
          </span>
        </section>
        <button class="primary-button" data-action="back">${esc(t('common.back'))}</button>
      </main>
    `;
    entering = false;
  };
  root.onclick = (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-lang],[data-toggle],[data-action]');
    if (!el) return;
    // After the change, so turning sound on answers with a tap and turning it off is silent.
    if (el.dataset.lang) actions.onLanguage(el.dataset.lang as Lang);
    else if (el.dataset.toggle) actions.onToggle(el.dataset.toggle as Toggle, el.dataset.on === '1');
    else if (el.dataset.action === 'guide') actions.onGuide();
    playSfx('tap');
    if (el.dataset.toggle === 'vibration' && el.dataset.on === '1') buzz('medium');
    if (el.dataset.action === 'back') actions.onBack();
    else render();
  };
  render();
}
