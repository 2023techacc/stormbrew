import type { Levels } from '../data/levels';
import { WEATHER_ELEMENTS, findBrew } from '../core/brewing';
import {
  WEAK_MULTIPLIER,
  cannotPlayReason,
  cardEffects,
  cardNeedsTarget,
  canTakeCover,
  hasRelic,
  healingLeft,
  HEALING_PER_FIGHT,
  SHATTER_MULTIPLIER,
  currentIntent,
  endTurn,
  enemyAttackDamage,
  enemyBrewPreview,
  enemyMoveBlock,
  isAlive,
  cardCost,
  isAttuned,
  isSheltered,
  isWeathered,
  lastingCount,
  playCard,
  shatterPreview,
  potionNeedsTarget,
  previewCardBrew,
  toggleExposure,
  usePotion,
} from '../core/combat';
import { discoverFrom, isKnown, type Grimoire } from '../core/grimoire';
import type {
  CardDef,
  CardInstance,
  Combatant,
  Effect,
  ElementId,
  RecipeDef,
  CombatEvent,
  CombatState,
  EnemyMove,
  EnemyState,
  LastingId,
  UnitRef,
  WeatherId,
} from '../core/types';
import { sandboxAddCard, sandboxRefillEnergy, sandboxSetWeather } from '../core/sandbox';
import { MIN_BROUGHT_TURNS, WEATHER_IDS, modifyDamage, skyWeather, turnsUntilChange } from '../core/weather';
import { CARDS, getCard } from '../data/cards';
import { DISTILLED_CARDS } from '../data/distilled';
import { getEnemy } from '../data/enemies';
import { RECIPES, SLUDGE, getRecipe } from '../data/recipes';
import { getSkyCard } from '../data/sky';
import { listOf, t } from '../i18n';
import {
  cardName,
  cardText,
  elementName,
  enemyName,
  moveName,
  recipeName,
  recipeText,
  relicName,
  skyName,
  weatherEffect,
  weatherName,
} from '../i18n/content';
import { esc, fitCards } from './dom';
import { combatFeedback } from './feedback';
import { levelIcons, renderLevelRules } from './levels';
import { playSfx } from './sound';
import { CARD_KIND_COLORS, RARE_COLOR, cardIcon, ELEMENTS, ENEMY_LOOKS, ICONS, RELIC_ICONS, WEATHERS } from './theme';
import { burst, capture, flash, floatText, fly, motionAllowed, shake } from './motion';
import { flashSky, setWeatherFx } from './weatherFx';

export interface CombatViewOptions {
  state: CombatState;
  /** Shown in the top bar before the turn number, e.g. "Fight 3". */
  label?: string;
  /** The run's weather levels; their rules can be listed during the fight. */
  levels?: Levels;
  /** Called when the player taps Continue after the fight ends. */
  onFinished: (state: CombatState) => void;
  onExit: () => void;
  /** Sandbox tools (add cards, change weather, refill energy, next enemy). */
  sandbox?: { onNextEnemy: () => void };
  /** Known recipes; unknown ones show as "???". Omit to show everything (sandbox). Updated as recipes are brewed. */
  grimoire?: Grimoire;
  /** Called after every change to the fight (for auto-save). */
  onChange?: (state: CombatState) => void;
}

type Overlay = 'none' | 'recipes' | 'cards' | 'levels';

/**
 * One fight. Touch flow: tap a card to select it, then tap an enemy (when the
 * card or its brew needs a target) or tap the card again.
 */
export function showCombat(root: HTMLElement, options: CombatViewOptions): void {
  const { state, grimoire } = options;
  let selectedUid: number | null = null;
  let selectedPotion: number | null = null;
  let hint = t(options.sandbox ? 'combat.hintSandbox' : 'combat.hintStart');
  let overlay: Overlay = 'none';
  const known = (recipeId: string) => !grimoire || isKnown(grimoire, recipeId);
  /** Cards in hand at the last render (and its turn), so newly drawn ones can slide in. */
  let shownHand = new Set<number>();
  let shownTurn = 0;
  let entering = true;
  /** The next render follows the end of a turn: the new hand waits for the old one to fly to the discard pile. */
  let drawDelay = false;
  let wasPlaying = state.status === 'playing';

  const render = () => {
    // A new turn's hand is all new, even a card that was in the last hand.
    const fresh = state.hand.map((c) => c.uid).filter((uid) => state.turn !== shownTurn || !shownHand.has(uid));
    shownHand = new Set(state.hand.map((c) => c.uid));
    shownTurn = state.turn;
    setWeatherFx(state.weather.current);
    root.innerHTML = renderCombat(state, {
      selectedUid,
      selectedPotion,
      hint,
      overlay,
      label: options.label,
      levels: options.levels,
      sandbox: !!options.sandbox,
      known,
      fresh,
      entering,
      drawDelay,
    });
    fitCards(root);
    entering = false;
    drawDelay = false;
  };

  /** After anything happens: learn brewed recipes, describe it, redraw, animate, play sounds, save. */
  const after = (events: CombatEvent[]) => {
    const found = grimoire ? discoverFrom(grimoire, events) : [];
    hint = describeEvents(state, events);
    if (found.length) {
      hint += ` ${ICONS.grimoire} ${t('combat.newRecipe', { names: listOf(found.map(recipeName)) })}`;
    }
    const before = readScreen(root);
    const turnBefore = shownTurn;
    render();
    animate(root, events);
    animateChanges(root, before, readScreen(root), state, {
      newTurn: state.turn > turnBefore && state.status === 'playing',
      ended: wasPlaying && state.status !== 'playing',
      lunges: events.filter((e) => e.type === 'enemyMove' && e.move.damage).length,
    });
    combatFeedback(events, state, wasPlaying);
    wasPlaying = state.status === 'playing';
    options.onChange?.(state);
  };

  const tryPlay = (uid: number, targetIndex?: number) => {
    const card = state.hand.find((c) => c.uid === uid);
    const ghost = capture(root.querySelector(`[data-uid="${uid}"]`));
    const intoCauldron =
      card !== undefined &&
      cardEffects(card, state.weather.current).some((e) => e.type === 'addElement' || e.type === 'brew' || e.type === 'catchWeather');
    const lasting = card !== undefined && getCard(card.defId).kind === 'power';
    const result = playCard(state, uid, targetIndex);
    if (!result.ok) {
      playSfx('deny');
      hint = result.reason;
      render();
      return;
    }
    selectedUid = null;
    playSfx('card');
    after(result.events);
    const target =
      targetIndex !== undefined
        ? `[data-unit="enemy-${targetIndex}"]`
        : lasting
          ? '.lasting-badges'
          : intoCauldron
            ? '.cauldron'
            : '[data-unit="player"]';
    fly(ghost, root.querySelector(target));
  };

  const tryPotion = (index: number, targetIndex?: number) => {
    const ghost = capture(root.querySelector(`[data-potion="${index}"]`));
    const result = usePotion(state, index, targetIndex);
    if (!result.ok) {
      playSfx('deny');
      hint = result.reason;
      render();
      return;
    }
    selectedPotion = null;
    after(result.events);
    fly(ghost, root.querySelector(targetIndex !== undefined ? `[data-unit="enemy-${targetIndex}"]` : '[data-unit="player"]'), {
      endScale: 0.6,
    });
  };

  const onPotionTap = (index: number) => {
    const id = state.potions[index];
    if (id === undefined || state.status !== 'playing') return;
    selectedUid = null;
    const needsTarget = potionNeedsTarget(state, index);
    const living = state.enemies.flatMap((e, i) => (isAlive(e) ? [i] : []));
    if (selectedPotion === index) {
      if (!needsTarget) return tryPotion(index);
      if (living.length === 1) return tryPotion(index, living[0]);
    }
    selectedPotion = index;
    playSfx('select');
    const text = plainText(recipeItem(id), state.weather.current, !!state.player.statuses.weak);
    const how = needsTarget ? (living.length === 1 ? 'combat.tapEnemyOrPotion' : 'combat.tapEnemy') : 'combat.tapPotionAgain';
    hint = `${ICONS.potion} ${t('combat.potionHint', { name: recipeName(id), text })} ${t(how)}`;
    render();
  };

  const onCardTap = (uid: number) => {
    const card = state.hand.find((c) => c.uid === uid);
    if (!card) return;
    const blocked = cannotPlayReason(state, card);
    if (blocked) {
      selectedUid = null;
      hint = blocked;
      render();
      shake(root.querySelector(`[data-uid="${uid}"]`));
      playSfx('deny');
      return;
    }

    const needsTarget = cardNeedsTarget(state, card);
    const living = state.enemies.flatMap((e, i) => (isAlive(e) ? [i] : []));
    if (selectedUid === uid) {
      // Second tap plays it when the target is obvious.
      if (!needsTarget) return tryPlay(uid);
      if (living.length === 1) return tryPlay(uid, living[0]);
    }
    selectedUid = uid;
    selectedPotion = null;
    playSfx('select');
    const effects = cardEffects(card, state.weather.current);
    const brew = previewCardBrew(state, { effects });
    const addsElement = effects.some(
      (e) => e.type === 'addElement' || (e.type === 'catchWeather' && WEATHER_ELEMENTS[state.weather.current]),
    );
    const overflow = state.cauldron.length >= state.cauldronSlots && addsElement;
    const what = !brew
      ? ''
      : alembicGamble(state, brew.recipe)
        ? t('combat.alembicBrew')
        : known(brew.recipe.id)
          ? `${recipeName(brew.recipe.id)}${t('common.colon')}${plainText(brewItem(brew.recipe.id, state), state.weather.current, !!state.player.statuses.weak)}`
          : t('combat.unknownBrew');
    const brewNote = brew ? `${t(overflow ? 'combat.overflowBrews' : 'combat.brews', { what })} ` : '';
    hint =
      brewNote +
      t(needsTarget ? (living.length === 1 ? 'combat.tapEnemyOrCard' : 'combat.tapEnemy') : 'combat.tapCardAgain');
    render();
  };

  const onEnemyTap = (index: number) => {
    if (selectedPotion !== null) {
      if (potionNeedsTarget(state, selectedPotion)) tryPotion(selectedPotion, index);
      return;
    }
    if (selectedUid === null) return;
    const card = state.hand.find((c) => c.uid === selectedUid);
    if (card && cardNeedsTarget(state, card)) tryPlay(card.uid, index);
  };

  const onEndTurn = () => {
    selectedUid = null;
    selectedPotion = null;
    playSfx('endTurn');
    // The hand flies to the discard pile while the new one is dealt.
    const ghosts = state.status === 'playing' ? state.hand.map((c) => capture(root.querySelector(`[data-uid="${c.uid}"]`))) : [];
    drawDelay = ghosts.some(Boolean);
    after(endTurn(state));
    const pile = root.querySelector('[data-pile="discard"]');
    ghosts.forEach((ghost, i) => fly(ghost, pile, { delay: i * 40, duration: 320, endScale: 0.2 }));
  };

  root.onclick = (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-uid],[data-enemy],[data-action],[data-add-card],[data-potion]');
    if (!el) {
      if (selectedUid !== null || selectedPotion !== null) {
        selectedUid = null;
        selectedPotion = null;
        hint = '';
        render();
      }
      return;
    }
    if ((el.dataset.action && el.dataset.action !== 'end-turn') || el.dataset.addCard !== undefined) playSfx('tap');
    if (el.dataset.uid !== undefined) onCardTap(Number(el.dataset.uid));
    else if (el.dataset.potion !== undefined) onPotionTap(Number(el.dataset.potion));
    else if (el.dataset.enemy !== undefined) onEnemyTap(Number(el.dataset.enemy));
    else if (el.dataset.action === 'end-turn') onEndTurn();
    else if (el.dataset.action === 'exposure') {
      if (canTakeCover(state)) after(toggleExposure(state));
      else {
        hint = `${RELIC_ICONS.stormVow} ${t('combat.noCover')}`;
        render();
      }
    }
    else if (el.dataset.action === 'forecast') {
      selectedUid = null;
      hint = describeForecast(state);
      render();
    }
    else if (el.dataset.action === 'lasting' && el.dataset.lasting) {
      const def = getCard(el.dataset.lasting);
      selectedUid = null;
      hint = `${cardIcon(def)} ${cardName(def)}${t('common.colon')}${plainText(cardItem(def), state.weather.current)}`;
      render();
    }
    else if (el.dataset.action === 'recipes' || el.dataset.action === 'cards' || el.dataset.action === 'levels') {
      overlay = el.dataset.action;
      render();
    } else if (el.dataset.action === 'close') {
      overlay = 'none';
      render();
    } else if (el.dataset.addCard !== undefined) {
      hint = sandboxAddCard(state, el.dataset.addCard)
        ? t('combat.addedCard', { name: cardName(getCard(el.dataset.addCard)) })
        : t('combat.handFull');
      overlay = 'none';
      render();
    } else if (el.dataset.action === 'weather') {
      const next = WEATHER_IDS[(WEATHER_IDS.indexOf(state.weather.current) + 1) % WEATHER_IDS.length] ?? 'clear';
      after(sandboxSetWeather(state, next));
    } else if (el.dataset.action === 'energy') {
      sandboxRefillEnergy(state);
      hint = t('combat.energyRefilled');
      render();
    } else if (el.dataset.action === 'next-enemy') {
      root.onclick = null;
      options.sandbox?.onNextEnemy();
    } else if (el.dataset.action === 'continue') {
      root.onclick = null;
      options.onFinished(state);
    } else if (el.dataset.action === 'exit') {
      root.onclick = null;
      options.onExit();
    }
  };

  render();
}

interface CombatUi {
  selectedUid: number | null;
  selectedPotion: number | null;
  hint: string;
  overlay: Overlay;
  label: string | undefined;
  levels: Levels | undefined;
  sandbox: boolean;
  known: (recipeId: string) => boolean;
  /** Cards drawn since the last render (they slide in). */
  fresh: readonly number[];
  /** The fight's first render (the screen fades in). */
  entering: boolean;
  /** Just after the end of a turn: drawn cards wait for the old hand to leave. */
  drawDelay: boolean;
}

function renderCombat(state: CombatState, ui: CombatUi): string {
  const { selectedUid, hint } = ui;
  const selected = state.hand.find((c) => c.uid === selectedUid);
  const targeting =
    (selected !== undefined && cardNeedsTarget(state, selected)) ||
    (ui.selectedPotion !== null && potionNeedsTarget(state, ui.selectedPotion));
  const { player } = state;

  return `
    <main class="combat ${ui.entering ? 'enter' : ''} ${state.status === 'lost' ? 'lost' : ''}" style="--weather-color: ${WEATHERS[state.weather.current].color}">
      <header class="top-bar">
        <span>${ui.label ? `${esc(ui.label)} · ` : ''}${esc(t('combat.turn', { turn: state.turn }))}</span>
        ${ui.sandbox ? renderSandboxTools() : ''}
        ${renderPotions(state, ui.selectedPotion)}
        <button class="text-button" data-action="exit">${esc(t('common.quit'))}</button>
      </header>

      ${renderForecast(state)}

      <section class="enemies">
        ${state.enemies.map((e, i) => renderEnemy(e, i, targeting, state, ui.known)).join('')}
      </section>

      ${renderCauldron(state, ui.known)}

      <p class="hint" aria-live="polite"><span>${esc(hint)}</span></p>

      <section class="player unit" data-unit="player">
        <span class="energy" title="${esc(t('combat.energy'))}">
          <span class="energy-value">${player.energy}/${player.maxEnergy}</span>
        </span>
        <span class="player-stats">
          <span class="unit-name">${esc(t('combat.you'))}${renderLasting(state)}${
            ui.levels && levelIcons(ui.levels)
              ? `<button class="levels-button" data-action="levels" aria-label="${esc(t('level.title'))}">${ICONS.rules}</button>`
              : ''
          }</span>
          ${renderHpBar(player)}
        </span>
      </section>

      <section class="hand" aria-label="${esc(t('combat.hand'))}" style="--n: ${state.hand.length}${ui.drawDelay ? '; --draw-delay: 0.3s' : ''}">
        ${state.hand.map((c) => renderCard(state, c, c.uid === selectedUid, ui.fresh.indexOf(c.uid))).join('')}
      </section>

      <footer class="controls">
        <span class="pile" data-pile="draw" title="${esc(t('combat.drawPile'))}">${ICONS.drawPile} ${state.drawPile.length}</span>
        <button class="stance ${player.exposed ? 'out' : 'cover'} ${canTakeCover(state) ? '' : 'locked'}" data-action="exposure"
          aria-label="${esc(t(player.exposed ? 'combat.outAria' : 'combat.coverAria'))}">
          <span>${player.exposed ? WEATHERS[state.weather.current].icon : ICONS.cover}</span>
          <small>${esc(t(player.exposed ? 'combat.out' : 'combat.cover'))}</small>
        </button>
        <button class="primary-button" data-action="end-turn" ${state.status === 'playing' ? '' : 'disabled'}>
          ${esc(t('combat.endTurn'))}
        </button>
        <span class="pile" data-pile="discard" title="${esc(t('combat.discardPile'))}">${ICONS.discardPile} ${state.discardPile.length}</span>
      </footer>

      ${ui.overlay === 'recipes' ? renderRecipeBook(state, ui.known) : ''}
      ${ui.overlay === 'cards' ? renderCardPicker() : ''}
      ${ui.overlay === 'levels' && ui.levels ? renderLevelRules(ui.levels) : ''}
      ${state.status === 'playing' ? '' : renderResult(state, ui.sandbox)}
    </main>
  `;
}

function renderEnemy(
  enemy: EnemyState,
  index: number,
  targeting: boolean,
  state: CombatState,
  known: (recipeId: string) => boolean,
): string {
  const weather = state.weather.current;
  const exposed = state.player.exposed;
  const look = ENEMY_LOOKS[enemy.defId] ?? { icon: '👾', color: '#888' };
  const name = enemyName(enemy.defId);
  if (!isAlive(enemy)) {
    return `<span class="enemy unit defeated" data-unit="enemy-${index}">
      <span class="enemy-body" style="--unit-color: ${look.color}">💨</span>
      <span class="unit-name">${esc(name)}</span>
    </span>`;
  }
  const move = currentIntent(enemy);
  // An enemy's own weather move happens before its attack, so preview damage in that weather.
  const attackWeather = move.weather ?? weather;
  const block = enemyMoveBlock(move, attackWeather);
  // A hunter's dive shows its bonus while you're out in the open.
  const damage = enemyAttackDamage(enemy, move, attackWeather, exposed);
  const intentParts = moveIcons(move, damage, block, exposed, state.rules?.statusExtra);
  // A brew fills up at the end of this turn: show its damage in the intent too.
  const brewing = enemyBrewPreview(enemy);
  const brewDamage = brewing?.effects.find((e) => e.type === 'damage');
  if (brewing && brewDamage?.type === 'damage') {
    const amount = enemyAttackDamage(enemy, { name: 'brew', damage: brewDamage.amount, element: brewDamage.element }, attackWeather);
    intentParts.push(`${ICONS.cauldron} ${amount}`);
  } else if (brewing) intentParts.push(ICONS.cauldron);
  const weathered = WEATHER_IDS.filter((w) => isWeathered(enemy, w));
  const def = getEnemy(enemy.defId);
  const hunter = [...def.moves, ...(def.phase2?.moves ?? [])].some((m) => m.exposedBonus);
  return `
    <button class="enemy unit ${targeting ? 'targetable' : ''}" data-enemy="${index}" data-unit="enemy-${index}"
      aria-label="${esc(t('combat.enemyAria', { name, hp: enemy.hp }))}">
      <span class="intent ${intentParts.length ? '' : 'idle'}" title="${esc(t('combat.nextMove', { move: moveName(move.name) }))}">${intentParts.join(' ') || esc(moveName(move.name))}</span>
      ${move.shatter ? `<small class="intent-note">${esc(t('combat.shatter', { n: SHATTER_MULTIPLIER, hp: shatterPreview(state, move, damage) }))}</small>` : ''}
      <span class="enemy-body" style="--unit-color: ${look.color}">${look.icon}</span>
      <span class="unit-name">
        ${esc(name)}
        ${
          weathered.length
            ? `<span class="weathered" title="${esc(t('combat.weathered', { weathers: weathered.map(weatherName).join(t('list.sep')) }))}">${weathered.map((w) => WEATHERS[w].icon).join('')}</span>`
            : ''
        }
        ${isSheltered(enemy) ? `<span class="weathered" title="${esc(t('combat.sheltered'))}">${ICONS.cover}</span>` : ''}
        ${hunter ? `<span class="weathered" title="${esc(t('combat.hunter'))}">${ICONS.hunter}</span>` : ''}
      </span>
      ${renderEnemyCauldron(enemy, brewing, known)}
      ${renderHpBar(enemy)}
    </button>
  `;
}

/** The Lasting cards played this fight, as small badges next to your name (tap one to read it). */
function renderLasting(state: CombatState): string {
  const cards = (Object.keys(state.lasting) as LastingId[]).filter((id) => lastingCount(state, id) > 0);
  if (cards.length === 0) return '';
  const badges = cards.map((id) => {
    const def = getCard(id);
    const n = lastingCount(state, id);
    const name = cardName(def);
    return `<button class="lasting-badge" data-action="lasting" data-lasting="${id}" title="${esc(name)}"
      aria-label="${esc(t('combat.lastingAria', { name }))}">${cardIcon(def)}${n > 1 ? `<small>×${n}</small>` : ''}</button>`;
  });
  return ` <span class="lasting-badges">${badges.join('')}</span>`;
}

/** A brewing enemy's small cauldron, and what it will brew this turn. */
function renderEnemyCauldron(enemy: EnemyState, brewing: RecipeDef | null, known: (recipeId: string) => boolean): string {
  const size = getEnemy(enemy.defId).cauldron?.size;
  if (!size) return '';
  const slots = Array.from({ length: size }, (_, i) => {
    const element = enemy.cauldron[i];
    return element
      ? `<span class="mini-slot" style="--chip-color: ${ELEMENTS[element].color}">${ELEMENTS[element].icon}</span>`
      : '<span class="mini-slot empty"></span>';
  }).join('');
  const note = enemy.spoiled
    ? `${ICONS.spoiled} ${esc(t('combat.spoiled'))}`
    : brewing
      ? esc(t('combat.enemyBrews', { name: known(brewing.id) ? recipeName(brewing.id) : '???' }))
      : '';
  return `<span class="enemy-cauldron" title="${esc(t('combat.enemyCauldron'))}">${ICONS.cauldron}${slots}<small>${note}</small></span>`;
}

function renderHpBar(unit: Combatant): string {
  const { hp, maxHp, block } = unit;
  const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  const burn = unit.statuses.burn ?? 0;
  const weak = unit.statuses.weak ?? 0;
  return `
    <span class="hp-row">
      ${block > 0 ? `<span class="block-badge" title="${esc(t('combat.block'))}">${ICONS.block} ${block}</span>` : ''}
      ${burn > 0 ? `<span class="burn-badge" title="${esc(t('combat.burnTitle', { n: burn }))}">${ICONS.burn} ${burn}</span>` : ''}
      ${weak > 0 ? `<span class="weak-badge" title="${esc(weak === 1 ? t('combat.weakTitle1') : t('combat.weakTitle', { n: weak }))}">${ICONS.weak} ${weak}</span>` : ''}
      <span class="hp-bar ${block > 0 ? 'has-block' : ''}">
        <span class="hp-fill" style="width: ${pct}%"></span>
        <span class="hp-text">${hp}/${maxHp}</span>
      </span>
    </span>
  `;
}

/** A card in hand. `drawOrder` ≥ 0 for a card just drawn: it slides in, one after another. */
function renderCard(state: CombatState, card: CardInstance, selected: boolean, drawOrder: number): string {
  const def = getCard(card.defId);
  const playable = cannotPlayReason(state, card) === null;
  return cardFace(def, state.weather.current, {
    className: `${selected ? 'selected' : ''} ${playable ? '' : 'unplayable'} ${drawOrder >= 0 ? 'drawn' : ''}`,
    attrs: `data-uid="${card.uid}"`,
    style: drawOrder >= 0 ? `--i: ${drawOrder}` : undefined,
    weak: !!state.player.statuses.weak,
    infusion: card.infusion,
    tuned: card.tuned,
    cost: cardCost(card, state.weather.current),
    attuned: isAttuned(card, state.weather.current),
  });
}

/** Japanese kana, Chinese characters and full-width forms: text that can break between any two characters. */
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;

/**
 * Roughly how wide a name's longest word is in bold text, in em. Card names
 * shrink to fit it (see .card-name) instead of breaking inside the word.
 * Japanese and Chinese names can wrap inside a word (Japanese between
 * phrases, see .card-name), so they only need to fit on two lines.
 */
function longestWordEm(name: string): number {
  const width = (ch: string) =>
    CJK.test(ch)
      ? 1
      : /[\u3131-\uD7A3]/.test(ch)
        ? 0.95
        : /[iljI.,'!]/.test(ch)
          ? 0.32
          : /[ftr]/.test(ch)
            ? 0.45
            : /[mwMW]/.test(ch)
              ? 0.95
              : /[A-Z]/.test(ch)
                ? 0.72
                : 0.62;
  return Math.max(
    ...name.split(/\s+/).map((word) => {
      const em = [...word].reduce((sum, ch) => sum + width(ch), 0) * 1.2;
      return CJK.test(word) ? Math.max(1.2, em / 2) : em;
    }),
  );
}

/** A card as a button. Also used on the map screens (rewards, shop, deck). */
export function cardFace(
  def: CardDef,
  weather: WeatherId,
  options: {
    className?: string;
    attrs?: string;
    weak?: boolean;
    infusion?: ElementId | undefined;
    /** What it costs right now, if that can differ. */
    cost?: number;
    /** Its Attuned bonus works in every weather. */
    tuned?: boolean | undefined;
    note?: string;
    /** The card's Attuned bonus is active (it glows in the weather's color). */
    attuned?: boolean;
    /** Extra inline style, e.g. CSS variables for animations. */
    style?: string | undefined;
  } = {},
): string {
  const added = def.effects.find((e) => e.type === 'addElement');
  const element = added?.type === 'addElement' ? added.element : undefined;
  const { infusion, cost = def.cost } = options;
  const infusionText = infusion ? ` ${t('card.addElement', { icon: ELEMENTS[infusion].icon })}` : '';
  const attunedTo = def.attuned?.weather;
  const name = cardName(def);
  const item = cardItem(def);
  const rare = def.rarity === 'rare';
  const aria = t('card.aria', { name, cost, text: plainText(item, weather, options.weak) + infusionText });
  return `
    <button class="card ${infusion ? 'infused' : ''} ${options.attuned ? 'attuned' : ''} ${rare ? 'rare' : ''} ${options.className ?? ''}" ${options.attrs ?? ''}
      style="--card-color: ${CARD_KIND_COLORS[def.kind]}${rare ? `; --rare-color: ${RARE_COLOR}` : ''}${attunedTo ? `; --attuned-color: ${WEATHERS[attunedTo].color}` : ''}${options.style ? `; ${options.style}` : ''}"
      aria-label="${esc(aria)}${rare ? ` ${esc(t('card.rare'))}` : ''}${options.tuned ? ` ${esc(t('card.tuned'))}` : ''}${options.attuned ? ` ${esc(t('card.attunedNow'))}` : ''}">
      ${rare ? `<span class="card-rarity" title="${esc(t('card.rare'))}">${ICONS.rare}</span>` : ''}
      <span class="card-cost ${cost < def.cost ? 'cheaper' : ''}">${cost}</span>
      ${element ? `<span class="card-element" style="--chip-color: ${ELEMENTS[element].color}">${ELEMENTS[element].icon}</span>` : ''}
      ${attunedTo && !element ? `<span class="card-element card-attuned" style="--chip-color: ${WEATHERS[attunedTo].color}" title="${esc(t('card.attunedTo', { weather: weatherName(attunedTo) }))}">${WEATHERS[attunedTo].icon}</span>` : ''}
      ${infusion ? `<span class="card-infusion" style="--chip-color: ${ELEMENTS[infusion].color}" title="${esc(t('card.infused'))}">${ELEMENTS[infusion].icon}</span>` : ''}
      ${options.tuned ? `<span class="card-tuned" title="${esc(t('card.tuned'))}">${ICONS.tuned}</span>` : ''}
      <span class="card-name" style="--name-em: ${longestWordEm(name).toFixed(2)}">${esc(name)}</span>
      <span class="card-icon">${cardIcon(def)}</span>
      <span class="card-text">${richText(item, weather, options.weak)}${esc(infusionText)}</span>
      ${options.note ? `<span class="card-note">${esc(options.note)}</span>` : ''}
    </button>
  `;
}

function renderSandboxTools(): string {
  return `
    <span class="sandbox-tools">
      <button class="tool-button" data-action="cards" title="${esc(t('sandbox.addCard'))}">＋🃏</button>
      <button class="tool-button" data-action="weather" title="${esc(t('sandbox.nextWeather'))}">🌦️</button>
      <button class="tool-button" data-action="energy" title="${esc(t('sandbox.refillEnergy'))}">${ICONS.energy}</button>
      <button class="tool-button" data-action="next-enemy" title="${esc(t('sandbox.nextEnemy'))}">👾</button>
    </span>
  `;
}

function renderCardPicker(): string {
  const row = (def: CardDef) => `
    <li><button class="picker-row" data-add-card="${esc(def.id)}">
      <span class="picker-icon">${cardIcon(def)}</span>
      <span class="recipe-body"><strong>${esc(cardName(def))}</strong> (${def.cost}) ${richText(cardItem(def), 'clear')}</span>
    </button></li>`;
  return `
    <span class="overlay" data-action="close">
      <span class="recipe-panel" role="dialog" aria-label="${esc(t('sandbox.addCard'))}" data-action="none">
        <span class="recipe-header">
          <h2>${esc(t('sandbox.addCard'))}</h2>
          <button class="text-button" data-action="close">${esc(t('common.close'))}</button>
        </span>
        <ul class="recipe-list">${[...Object.values(CARDS), ...Object.values(DISTILLED_CARDS)].map(row).join('')}</ul>
      </span>
    </span>
  `;
}

function elementChip(element: ElementId): string {
  const look = ELEMENTS[element];
  return `<span class="slot filled" style="--chip-color: ${look.color}" title="${esc(elementName(element))}">${look.icon}</span>`;
}

function renderPotions(state: CombatState, selected: number | null): string {
  if (state.potions.length === 0) return '';
  return `
    <span class="potion-belt" aria-label="${esc(t('combat.potions'))}">
      ${state.potions
        .map((id, i) => {
          const recipe = getRecipe(id);
          return `<button class="potion ${selected === i ? 'selected' : ''}" data-potion="${i}" title="${esc(recipeName(id))}">
            ${ICONS.potion}<small>${recipe.elements.map((e) => ELEMENTS[e].icon).join('')}</small></button>`;
        })
        .join('')}
    </span>
  `;
}

/** Whether this brew is Sludge that the Alembic will turn into a random brew. */
function alembicGamble(state: CombatState, recipe: RecipeDef): boolean {
  return recipe.id === SLUDGE.id && hasRelic(state, 'alembic');
}

/** The cauldron's slots and what brewing now would make. */
function renderCauldron(state: CombatState, known: (recipeId: string) => boolean): string {
  const weather = state.weather.current;
  const slots = Array.from({ length: Math.max(state.cauldronSlots, state.cauldron.length) }, (_, i) => {
    const element = state.cauldron[i];
    return element ? elementChip(element) : '<span class="slot empty"></span>';
  }).join('');
  let preview = esc(t('cauldron.empty'));
  if (state.cauldron.length > 0) {
    const brew = findBrew(state.cauldron);
    const stirNow = esc(t('cauldron.stirNow'));
    preview = alembicGamble(state, brew.recipe)
      ? `${stirNow} <strong>${RELIC_ICONS.alembic} ${esc(t('cauldron.randomBrew'))}</strong> · ${esc(t('cauldron.alembicNote'))}`
      : known(brew.recipe.id)
        ? `${stirNow} <strong>${esc(recipeName(brew.recipe.id))}</strong> · ${richText(brewItem(brew.recipe.id, state), weather, !!state.player.statuses.weak)}`
        : `${stirNow} <strong>???</strong> · ${esc(t('cauldron.unknown'))}`;
  }
  if (state.bottleNext > 0) preview += ` <strong>${ICONS.potion} ${esc(t('cauldron.bottled'))}</strong>`;
  if (state.doubleNext > 0) preview += ` <strong>${ICONS.double} ${esc(t('cauldron.doubled'))}</strong>`;
  return `
    <button class="cauldron" data-action="recipes" aria-label="${esc(t('cauldron.aria'))}">
      <span class="cauldron-row">
        <span class="cauldron-icon">${ICONS.cauldron}</span>
        <span class="slots">${slots}</span>
        <span class="book-icon">${ICONS.recipes}</span>
      </span>
      <span class="brew-preview">${preview}</span>
    </button>
  `;
}

function renderRecipeBook(state: CombatState, known: (recipeId: string) => boolean): string {
  const weather = state.weather.current;
  const row = (r: RecipeDef) =>
    known(r.id)
      ? `
    <li class="recipe">
      <span class="recipe-elements">${r.elements.map((e) => ELEMENTS[e].icon).join('')}</span>
      <span class="recipe-body"><strong>${esc(recipeName(r.id))}</strong> ${richText(brewItem(r.id, state), weather, !!state.player.statuses.weak)}</span>
    </li>`
      : `
    <li class="recipe unknown">
      <span class="recipe-elements">${r.elements.map(() => '❔').join('')}</span>
      <span class="recipe-body"><strong>???</strong> ${esc(t('recipes.unknown'))}</span>
    </li>`;
  const discovered = RECIPES.filter((r) => known(r.id)).length;
  const catches = (['rain', 'storm', 'heatwave', 'snow'] as const)
    .map((w) => {
      const element = WEATHER_ELEMENTS[w];
      return `${weatherName(w)} ${element ? ELEMENTS[element].icon : ''}`;
    })
    .join(t('list.sep'));
  const rules = t('recipes.rules', { slots: state.cauldronSlots, catches, sludge: recipeText(SLUDGE.id) });
  const healing = t('recipes.healing', { max: HEALING_PER_FIGHT, left: healingLeft(state) });
  return `
    <span class="overlay" data-action="close">
      <span class="recipe-panel" role="dialog" aria-label="${esc(t('recipes.title'))}" data-action="none">
        <span class="recipe-header">
          <h2>${esc(t('recipes.title'))} <small class="muted">${discovered}/${RECIPES.length}</small></h2>
          <button class="text-button" data-action="close">${esc(t('common.close'))}</button>
        </span>
        <span class="recipe-rules">${esc(rules)}</span>
        <span class="recipe-rules">${ICONS.heal} ${esc(healing)}</span>
        <ul class="recipe-list">${RECIPES.map(row).join('')}</ul>
      </span>
    </span>
  `;
}

function renderResult(state: CombatState, sandbox: boolean): string {
  const won = state.status === 'won';
  return `
    <span class="overlay">
      <span class="result-panel">
        <h2>${esc(t(won ? 'result.victory' : 'result.defeat'))}</h2>
        <p>${esc(won ? (state.turn === 1 ? t('result.wonIn1') : t('result.wonIn', { turns: state.turn })) : t('result.lost'))}</p>
        <button class="primary-button" data-action="continue">${esc(t(sandbox ? 'result.reset' : 'common.continue'))}</button>
      </span>
    </span>
  `;
}

function renderForecast(state: CombatState): string {
  const { current, forecast } = state.weather;
  const next = forecast[0];
  const after = hasRelic(state, 'barometer') ? forecast[1] : undefined;
  const turns = turnsUntilChange(state.weather, state.turn);
  // The Sky Anchor holds the weather: the next one only comes when something changes it.
  const when = hasRelic(state, 'skyAnchor')
    ? `${ICONS.anchor} ${t('forecast.anchored')}`
    : turns === 1
      ? t('forecast.nextTurn')
      : t('forecast.inTurns', { n: turns });
  return `
    <button class="forecast" data-action="forecast" aria-label="${esc(t('forecast.aria'))}">
      <span class="forecast-now" style="--chip-color: ${WEATHERS[current].color}">
        <span class="forecast-icon">${WEATHERS[current].icon}</span>
        <span class="forecast-text">
          <strong>${esc(skyName(state.weather.currentCard))}</strong>
          <small>${esc(weatherEffect(current))}</small>
        </span>
      </span>
      ${
        next
          ? `<span class="forecast-next" title="${esc(t('forecast.nextWeather'))}">
              <small>${esc(when)}</small>
              <span class="forecast-icons">
                <span class="forecast-icon" title="${esc(skyName(next))}">${WEATHERS[skyWeather(next)].icon}</span>
                ${after ? `<span class="forecast-icon later" title="${esc(t('forecast.then', { name: skyName(after) }))}">${WEATHERS[skyWeather(after)].icon}</span>` : ''}
              </span>
            </span>`
          : ''
      }
    </button>
  `;
}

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
function describeExposure(state: CombatState): string {
  const weather = state.weather.current;
  const element = WEATHER_ELEMENTS[weather];
  if (!state.player.exposed) return `${ICONS.cover} ${t('exposure.cover')}`;
  if (!element) return t('exposure.outClear', { weather: weatherName(weather) });
  const harm = weather === 'storm' ? ` ${t('exposure.lightning')}` : weather === 'heatwave' ? ` ${t('exposure.burn')}` : '';
  const out = t('exposure.out', { weather: weatherName(weather), icon: ELEMENTS[element].icon, element: elementName(element) });
  return out + harm;
}

/** What isn't in the forecast bar itself, which shows what the weather does. */
function describeForecast(state: CombatState): string {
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
function describeSkyCard(id: string): string {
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

/** A short message about the most important thing that just happened. */
function describeEvents(state: CombatState, events: CombatEvent[]): string {
  const messages: string[] = [];
  const enemy = (index: number) => {
    const found = state.enemies[index];
    return found ? enemyName(found.defId) : t('ev.anEnemy');
  };
  const element = (e: ElementId) => ({ icon: ELEMENTS[e].icon, element: elementName(e) });
  let actingEnemy = t('ev.anEnemy');
  for (const event of events) {
    if (event.type === 'enemyMove') {
      actingEnemy = enemy(event.index);
    } else if (event.type === 'weather') {
      const weather = weatherName(event.to);
      const what =
        event.cause === 'schedule'
          ? t('ev.weatherSchedule', { weather })
          : event.cause === 'enemy'
            ? t('ev.weatherEnemy', { enemy: actingEnemy, weather })
            : t('ev.weatherPlayer', { weather });
      messages.push(`${WEATHERS[event.to].icon} ${what} ${weatherEffect(event.to)}`);
    } else if (event.type === 'potion') {
      messages.push(`${ICONS.potion} ${t('ev.potion', { name: recipeName(event.recipeId) })}`);
    } else if (event.type === 'potionGained') {
      messages.push(`${ICONS.potion} ${t('ev.potionGained', { name: recipeName(event.recipeId) })}`);
    } else if (event.type === 'brew' && event.bottled) {
      messages.push(`${ICONS.potion} ${t('ev.bottled', { name: recipeName(event.recipeId) })}`);
    } else if (event.type === 'brew') {
      const used = event.used.map((e) => ELEMENTS[e].icon).join('');
      messages.push(
        `${ICONS.cauldron} ${
          event.recipeId === SLUDGE.id ? t('ev.sludge', { used }) : t('ev.brew', { used, name: recipeName(event.recipeId) })
        }`,
      );
    } else if (event.type === 'forecast') {
      const next = state.weather.forecast[0];
      if (next) messages.push(`${ICONS.sky} ${t('ev.forecast', { sky: describeSkyCard(next) })}`);
    } else if (event.type === 'skyAdded') {
      const cards = listOf(event.cards.map(describeSkyCard));
      messages.push(`${ICONS.sky} ${t('ev.skyAdded', { enemy: enemy(event.index), cards })}`);
    } else if (event.type === 'enemyBrew') {
      messages.push(
        event.recipeId === SLUDGE.id
          ? t('ev.enemySludge', { enemy: enemy(event.index) })
          : `${ICONS.cauldron} ${t('ev.enemyBrew', { enemy: enemy(event.index), name: recipeName(event.recipeId) })}`,
      );
    } else if (event.type === 'pilfer') {
      messages.push(t(event.kept ? 'ev.pilfer' : 'ev.pilferLost', { enemy: enemy(event.index), ...element(event.element) }));
    } else if (event.type === 'spoiled') {
      messages.push(`${ICONS.spoiled} ${t('ev.spoiled', { enemy: enemy(event.index) })}`);
    } else if (event.type === 'element' && event.fromWeather) {
      messages.push(t('ev.caught', { weather: weatherName(state.weather.current), ...element(event.element) }));
    } else if (event.type === 'spill') {
      messages.push(t('ev.spill', element(event.element)));
    } else if (event.type === 'exposure') {
      messages.push(describeExposure(state));
    } else if (event.type === 'damage' && event.source === 'lightning') {
      messages.push(
        `${ICONS.lightning} ${
          event.target.side === 'player' ? t('ev.lightningYou') : t('ev.lightning', { enemy: enemy(event.target.index) })
        }`,
      );
    } else if (event.type === 'steal') {
      messages.push(t('ev.steal', { enemy: enemy(event.index), ...element(event.element) }));
    } else if (event.type === 'heal') {
      messages.push(`${ICONS.heal} ${t('ev.healingLeft', { n: healingLeft(state) })}`);
    } else if (event.type === 'enemyHeal' && event.amount > 0) {
      messages.push(`${ICONS.heal} ${t('ev.enemyHeal', { enemy: enemy(event.index), n: event.amount })}`);
    } else if (event.type === 'shatter') {
      messages.push(`${ICONS.shatter} ${t('ev.shatter', { enemy: actingEnemy, n: SHATTER_MULTIPLIER })}`);
    } else if (event.type === 'relic') {
      messages.push(`${RELIC_ICONS[event.relic] ?? ''} ${t('ev.triggered', { name: relicName(event.relic) })}`);
    } else if (event.type === 'lasting') {
      const def = getCard(event.card);
      messages.push(`${cardIcon(def)} ${t('ev.lasting', { name: cardName(def) })}`);
    } else if (event.type === 'lastingEffect') {
      const def = getCard(event.card);
      messages.push(`${cardIcon(def)} ${t('ev.triggered', { name: cardName(def) })}`);
    }
  }
  return messages.join(' ');
}

interface HasText {
  effects: readonly Effect[];
  text: string;
  /** How much less its damage is than its effects say. */
  less?: number | undefined;
}

/** A card's effects with its text in the current language. */
function cardItem(def: CardDef): HasText {
  return { effects: def.effects, text: cardText(def) };
}

/** A recipe's effects with its text in the current language. */
function recipeItem(id: string): HasText {
  return { effects: getRecipe(id).effects, text: recipeText(id) };
}

/** The same for brewing it now, when a weather level may have watered it down. */
function brewItem(id: string, state: CombatState): HasText {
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
function plainText(item: HasText, weather: WeatherId, weak = false): string {
  return item.text.replace('{damage}', String(damageNumbers(item, weather, weak)?.now ?? ''));
}

/** Like plainText, as HTML, with damage changed by weather or Weak highlighted. */
function richText(item: HasText, weather: WeatherId, weak = false): string {
  const damage = damageNumbers(item, weather, weak);
  if (!damage || !item.text.includes('{damage}')) return esc(plainText(item, weather, weak));
  const [before = '', after = ''] = esc(item.text).split('{damage}');
  const change = damage.now > damage.base ? 'buffed' : damage.now < damage.base ? 'nerfed' : '';
  return `${before}<span class="${change}">${damage.now}</span>${after}`;
}

function unitSelector(ref: UnitRef): string {
  return ref.side === 'player' ? '[data-unit="player"]' : `[data-unit="enemy-${ref.index}"]`;
}

/** Floating numbers and hit flashes for what just happened. */
function animate(root: HTMLElement, events: CombatEvent[]): void {
  // Attacking enemies lunge at you, one after another.
  let lunges = 0;
  for (const event of events) {
    if (event.type !== 'enemyMove' || !event.move.damage) continue;
    const body = root.querySelector<HTMLElement>(`[data-unit="enemy-${event.index}"] .enemy-body`);
    if (!body) continue;
    body.style.animationDelay = `${lunges++ * 160}ms`;
    flash(body, 'lunge');
  }
  // New elements pop into the cauldron's last slots.
  const added = events.filter((e) => e.type === 'element').length;
  const filled = [...root.querySelectorAll<HTMLElement>('.cauldron .slot.filled')];
  for (const slot of filled.slice(Math.max(0, filled.length - added))) flash(slot, 'pop');

  for (const event of events) {
    if (event.type === 'weather') {
      flash(root.querySelector('.forecast'), 'weather-changed');
      continue;
    }
    if (event.type === 'brew') {
      const cauldron = root.querySelector<HTMLElement>('.cauldron');
      flash(cauldron, 'brewed');
      if (cauldron) floatText(cauldron, recipeName(event.recipeId), 'brew');
      continue;
    }
    if (event.type === 'heal') {
      const player = root.querySelector<HTMLElement>('[data-unit="player"]');
      if (player && event.amount > 0) floatText(player, `+${event.amount}`, 'heal');
      continue;
    }
    if (event.type === 'enemyBrew') {
      const unit = root.querySelector<HTMLElement>(`[data-unit="enemy-${event.index}"]`);
      flash(unit, 'brewed');
      if (unit) floatText(unit, recipeName(event.recipeId), 'brew');
      continue;
    }
    if (event.type === 'steal') {
      const cauldron = root.querySelector<HTMLElement>('.cauldron');
      flash(cauldron, 'hit');
      if (cauldron) floatText(cauldron, `-${ELEMENTS[event.element].icon}`, 'damage');
      continue;
    }
    if (event.type === 'enemyHeal') {
      const unit = root.querySelector<HTMLElement>(`[data-unit="enemy-${event.index}"]`);
      if (unit && event.amount > 0) floatText(unit, `+${event.amount}`, 'heal');
      continue;
    }
    if (event.type === 'shatter') {
      const player = root.querySelector<HTMLElement>('[data-unit="player"]');
      shake(player);
      if (player) floatText(player, `${ICONS.shatter} -${event.amount} ${ICONS.block}`, 'damage');
      continue;
    }
    if (event.type === 'lasting' || event.type === 'lastingEffect') {
      flash(root.querySelector(`[data-lasting="${event.card}"]`), 'pop');
      continue;
    }
    if (event.type !== 'damage' && event.type !== 'block') continue;
    const unit = root.querySelector<HTMLElement>(unitSelector(event.target));
    if (!unit) continue;
    if (event.type === 'damage') {
      const icon = event.source === 'burn' ? ` ${ICONS.burn}` : event.source === 'lightning' ? ` ${ICONS.lightning}` : '';
      floatText(unit, event.amount > 0 ? `-${event.amount}${icon}` : t('combat.blocked'), `damage ${event.source ?? ''}`);
      if (event.amount > 0) flash(unit);
      if (event.source === 'lightning') {
        flash(root.querySelector('.combat'), 'lightning-flash');
        flashSky();
      }
    } else floatText(unit, `+${event.amount} ${ICONS.block}`, 'block');
  }
}

/** What a unit showed on screen, read back from it so the next redraw can animate the change. */
interface ShownUnit {
  alive: boolean;
  hp: number;
  maxHp: number;
  block: number;
  burn: number;
  weak: number;
  intent: string;
}

interface Shown {
  units: Map<string, ShownUnit>;
  energy: number;
}

const firstNumbers = (el: Element | null): number[] => (el?.textContent?.match(/\d+/g) ?? []).map(Number);

function readScreen(root: HTMLElement): Shown {
  const units = new Map<string, ShownUnit>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-unit]')) {
    const [hp = 0, maxHp = 1] = firstNumbers(el.querySelector('.hp-text'));
    units.set(el.dataset.unit ?? '', {
      alive: !el.classList.contains('defeated'),
      hp,
      maxHp,
      block: firstNumbers(el.querySelector('.block-badge'))[0] ?? 0,
      burn: firstNumbers(el.querySelector('.burn-badge'))[0] ?? 0,
      weak: firstNumbers(el.querySelector('.weak-badge'))[0] ?? 0,
      intent: el.querySelector('.intent')?.textContent?.trim() ?? '',
    });
  }
  return { units, energy: firstNumbers(root.querySelector('.energy-value'))[0] ?? 0 };
}

/**
 * Animates what changed between two redraws: health bars slide (a hit leaves a
 * pale chunk that drains away), defeated enemies fall, new Block, Burn, Weak
 * and intents pop in, the energy orb empties or refills, a new turn shows a
 * banner, and the end of the fight brings in its result.
 */
function animateChanges(
  root: HTMLElement,
  before: Shown,
  now: Shown,
  state: CombatState,
  what: { newTurn: boolean; ended: boolean; lunges: number },
): void {
  for (const [key, was] of before.units) {
    const is = now.units.get(key);
    const unit = root.querySelector<HTMLElement>(`[data-unit="${key}"]`);
    if (!is || !unit) continue;
    if (was.alive && !is.alive) {
      const enemy = state.enemies[Number(key.split('-')[1])];
      fall(unit, enemy ? (ENEMY_LOOKS[enemy.defId]?.icon ?? '👾') : '👾');
      continue;
    }
    if (!is.alive) continue;
    if (was.hp !== is.hp) slideHp(unit, was, is);
    if (is.block > was.block) flash(unit.querySelector('.block-badge'), 'pop');
    if (is.burn > was.burn) flash(unit.querySelector('.burn-badge'), 'pop');
    if (is.weak > was.weak) flash(unit.querySelector('.weak-badge'), 'pop');
    if (was.intent && is.intent !== was.intent) flash(unit.querySelector('.intent'), 'intent-new');
  }
  if (now.energy < before.energy) flash(root.querySelector('.energy'), 'spend');
  else if (now.energy > before.energy) flash(root.querySelector('.energy'), 'refill');
  if (what.newTurn && motionAllowed()) {
    const banner = document.createElement('span');
    banner.className = 'turn-banner';
    banner.setAttribute('aria-hidden', 'true');
    banner.textContent = t('combat.turn', { turn: state.turn });
    // After the enemies' attacks have landed.
    banner.style.animationDelay = `${0.2 + what.lunges * 0.16}s`;
    banner.addEventListener('animationend', () => banner.remove());
    root.querySelector('.combat')?.appendChild(banner);
  }
  if (what.ended) {
    flash(root.querySelector('.overlay'), 'fade-in');
    const panel = root.querySelector('.result-panel');
    flash(panel, 'result-in');
    if (state.status === 'won') burst(panel, ['✨', '⭐', ...Object.values(ELEMENTS).map((e) => e.icon)], 14);
  }
}

/** A health bar moves to its new value: a hit drops it at once and the lost part drains away; healing fills it up. */
function slideHp(unit: HTMLElement, was: ShownUnit, is: ShownUnit): void {
  const bar = unit.querySelector('.hp-bar');
  const fill = bar?.querySelector<HTMLElement>('.hp-fill');
  if (!bar || !fill || !motionAllowed()) return;
  const pct = (u: ShownUnit) => Math.max(0, Math.min(100, (u.hp / Math.max(1, u.maxHp)) * 100));
  const from = pct(was);
  const to = pct(is);
  if (to > from) {
    fill.animate([{ width: `${from}%`, filter: 'brightness(1.6)' }, { width: `${to}%` }], { duration: 450, easing: 'ease-out' });
    return;
  }
  const lost = document.createElement('span');
  lost.className = 'hp-lost';
  Object.assign(lost.style, { left: `${to}%`, width: `${from - to}%` });
  bar.insertBefore(lost, bar.querySelector('.hp-text'));
  const drain = lost.animate([{ width: `${from - to}%` }, { width: `${from - to}%`, offset: 0.35 }, { width: '0%' }], {
    duration: 800,
    easing: 'ease-in',
  });
  drain.onfinish = () => lost.remove();
  drain.oncancel = () => lost.remove();
}

/** A defeated enemy's figure tips over and fades while the puff of smoke takes its place. */
function fall(unit: HTMLElement, icon: string): void {
  flash(unit, 'dying');
  const body = unit.querySelector<HTMLElement>('.enemy-body');
  if (!body || !motionAllowed()) return;
  // Laid over the body rather than inside it, which is still hidden until its puff of smoke pops in.
  const figure = document.createElement('span');
  figure.className = 'falling';
  figure.setAttribute('aria-hidden', 'true');
  figure.textContent = icon;
  Object.assign(figure.style, {
    left: `${body.offsetLeft}px`,
    top: `${body.offsetTop}px`,
    width: `${body.offsetWidth}px`,
    height: `${body.offsetHeight}px`,
    fontSize: getComputedStyle(body).fontSize,
  });
  unit.appendChild(figure);
  figure.addEventListener('animationend', () => figure.remove());
}
