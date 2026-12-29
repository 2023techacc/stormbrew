import { pendingPick } from '../../src/core/events';
import type { MapNode } from '../../src/core/map';
import type { Rng } from '../../src/core/rng';
import {
  GOLD_REWARD,
  MAX_DISTILLS,
  INFUSE_ELEMENTS,
  RARE_CHANCE,
  SHOP_PRICES,
  availableNodes,
  buyCard,
  buyPotion,
  buyRelic,
  buySky,
  canInfuse,
  canTune,
  currentNode,
  infuseCard,
  relicsLeft,
  removeCard,
  rest,
  restHealAmount,
  skyRemovalBlocked,
  tuneCard,
  type RunState,
  beltSize,
} from '../../src/core/run';
import type { ElementId, WeatherId } from '../../src/core/types';
import { WEATHER_IDS } from '../../src/core/weather';
import { ACTS, LAST_ACT, getAct } from '../../src/data/acts';
import { RARE_POOL, REWARD_POOL } from '../../src/data/cards';
import type { EventOption, EventOutcome } from '../../src/data/events';
import { levelRule } from '../../src/data/levels';
import { FightModel, type FightGuess } from './fightModel';
import trained from './fightModel.json';
import type { RunPolicy } from './smartplay';

/**
 * Decides everything outside fights by what the fights still to come would
 * cost, as the fight model predicts it: a card, relic or weather card is worth
 * what having it saves, and a path what can be won on it against the danger of
 * dying there. Costs and gains are all in HP.
 */
export interface PlanOptions {
  /** What losing a fight costs, in HP. */
  death: number;
  /** What a gold coin is worth: it only helps at the next shop. */
  gold: number;
  /** How much the later acts count: the deck will change a lot before then. */
  later: number;
  /**
   * How much a lasting gain (a card, relic or infusion) counts against HP now.
   * Below 1, since the HP it saves later could often be healed for free, and
   * the best of many guesses is usually guessed too high.
   */
  lasting: number;
  /** What each HP left at the end of the act is worth. */
  carry: number;
  /** How much more than the best card a brew has to save to use a distill on it now, unless more would be wasted. */
  distill: number;
}

/** What tuning a card saves in a fight against infusing the best one: 2.8 HP and 1.8 (PLAN §12.36). The model doesn't know tuned cards. */
const TUNING = 1.5;

export const PLAN: PlanOptions = { death: 150, gold: 0.03, later: 0.7, lasting: 0.15, carry: 0.1, distill: 12 };

/** Event outcomes that last for the rest of the run. */
const LASTING_OUTCOMES: readonly EventOutcome['type'][] = ['maxHp', 'relic', 'infuse', 'removeCard', 'swapCard', 'rareCard', 'removeSky', 'chooseSky'];

/** HP values the path search tells apart. */
const HP_STEP = 5;

/** How often each weather, best first, is the best of those a fight offers (see rollWeathers in core/run.ts). */
export function bestOdds(order: readonly WeatherId[], relics: readonly string[]): number[] {
  const size = relics.includes('cloudSeed') ? 3 : 2;
  const offers = Array.from({ length: 2 ** order.length }, (_, bits) => order.filter((__, i) => bits & (2 ** i))).filter(
    (offer) => offer.length === size && (!relics.includes('thunderDrum') || offer.includes('storm')),
  );
  return order.map((id) => offers.filter((offer) => offer[0] === id).length / offers.length);
}

export function plannedPolicy(model: FightModel, options: PlanOptions = PLAN): RunPolicy {
  const costOf = (g: FightGuess) => g.hpLost + g.risk * options.death;

  /**
   * What encounters would cost, choosing the best of the weathers each fight offers: the average over
   * all the offers there can be, before knowing which enemies it will be.
   */
  const guess = (run: RunState, encounters: readonly (readonly string[])[], hps: readonly number[]): FightGuess[][] => {
    const byWeather = WEATHER_IDS.map((weather) => {
      const guesses = model.guess(run, weather, encounters, hps);
      return { weather, guesses, cost: guesses.flat().reduce((sum, g) => sum + costOf(g), 0) };
    }).sort((a, b) => a.cost - b.cost);
    const odds = bestOdds(byWeather.map((w) => w.weather), run.relics);
    return encounters.map((_, e) =>
      hps.map((__, h) => {
        const mean = { hpLost: 0, risk: 0 };
        byWeather.forEach(({ guesses }, w) => {
          const g = guesses[e]?.[h];
          mean.hpLost += (odds[w] ?? 0) * (g?.hpLost ?? 0);
          mean.risk += (odds[w] ?? 0) * (g?.risk ?? 0);
        });
        return mean;
      }),
    );
  };

  /** What the fights to come will cost a run like this, played at a typical HP. */
  const futureCost = (run: RunState): number => {
    let total = 0;
    const floor = currentNode(run)?.floor ?? -1;
    for (const act of ACTS) {
      if (act.number < run.act || (act.number === run.act && currentNode(run)?.type === 'boss')) continue;
      const left = act.number === run.act ? Math.max(0.1, 1 - (floor + 1) / 10) : 1;
      const weight = options.later ** (act.number - run.act);
      const hps = [run.maxHp * 0.75];
      for (const [tier, fights] of [
        [act.encounters.hard, 4 * left],
        [act.encounters.elite, 1.2 * left],
        [act.encounters.boss, 1],
      ] as const) {
        const guesses = guess(run, tier, hps).flat();
        total += (weight * fights * guesses.reduce((sum, g) => sum + costOf(g), 0)) / guesses.length;
      }
    }
    return total;
  };

  /** The run with something changed, to compare with. */
  const changed = (run: RunState, change: Partial<RunState>): RunState => ({ ...run, ...change });
  const withCard = (run: RunState, id: string) => changed(run, { deck: [...run.deck, { id }] });
  const withRelic = (run: RunState, id: string) =>
    changed(run, {
      relics: [...run.relics, id],
      maxHp: run.maxHp + (id === 'heartyStew' ? 10 : 0),
    });
  const without = <T>(items: readonly T[], index: number) => items.filter((_, i) => i !== index);
  const withInfusion = (run: RunState, index: number, infusion: ElementId) =>
    changed(run, { deck: run.deck.map((c, i) => (i === index ? { ...c, infusion } : c)) });

  /** The option that saves the most, and how much. */
  function best<T>(run: RunState, items: readonly T[], change: (item: T) => RunState): { item?: T; gain: number } {
    if (!items.length) return { gain: 0 };
    const now = futureCost(run);
    let found: { item?: T; gain: number } = { gain: -Infinity };
    for (const item of items) {
      const gain = now - futureCost(change(item));
      if (gain > found.gain) found = { item, gain };
    }
    return found;
  }

  /** Deck positions, one for each different card. */
  const distinct = (run: RunState, allowed: (i: number) => boolean = () => true) => {
    const seen = new Set<string>();
    return run.deck.flatMap((c, i) => {
      const key = `${c.id}/${c.infusion ?? ''}/${c.tuned ?? ''}`;
      if (!allowed(i) || seen.has(key)) return [];
      seen.add(key);
      return [i];
    });
  };
  const bestRemoval = (run: RunState, indices = distinct(run)) => best(run, indices, (i) => changed(run, { deck: without(run.deck, i) }));
  const bestInfusion = (run: RunState, elements: readonly ElementId[] = INFUSE_ELEMENTS) => {
    const spots = distinct(run, (i) => canInfuse(run.deck[i] ?? { id: '' }));
    return best(run, spots.flatMap((index) => elements.map((element) => ({ index, element }))), (o) => withInfusion(run, o.index, o.element));
  };
  const bestChart = (run: RunState) =>
    best(run, run.sky.flatMap((_, i) => (skyRemovalBlocked(run, i) ? [] : [i])), (i) => changed(run, { sky: without(run.sky, i) }));

  /** What a random relic, or the best of some random cards, usually saves. */
  const relicGain = (run: RunState, rng: Rng) => {
    const ids = rng.shuffle(relicsLeft(run)).slice(0, 6);
    if (!ids.length) return 0;
    const now = futureCost(run);
    return ids.reduce((sum, id) => sum + now - futureCost(withRelic(run, id)), 0) / ids.length;
  };
  const cardGain = (run: RunState, rng: Rng, pool: readonly string[], choices = 3) => {
    let total = 0;
    for (let i = 0; i < 2; i++) total += Math.max(0, best(run, rng.shuffle(pool).slice(0, choices), (id) => withCard(run, id)).gain);
    return total / 2;
  };

  /**
   * What a place on the map is worth, arriving with this much HP: the best path
   * from there to the act's boss, with what it wins and the danger on the way.
   */
  function pathValues(run: RunState, rng: Rng): (node: MapNode, hp: number) => number {
    const { encounters } = getAct(run.act);
    const steps = Math.ceil(run.maxHp / HP_STEP);
    const hps = Array.from({ length: steps + 1 }, (_, i) => Math.max(1, Math.min(run.maxHp, i * HP_STEP)));
    const average = (tier: string[][]) => {
      const guesses = guess(run, tier, hps);
      return hps.map((_, h) => ({
        hpLost: guesses.reduce((sum, g) => sum + (g[h]?.hpLost ?? 0), 0) / guesses.length,
        risk: guesses.reduce((sum, g) => sum + (g[h]?.risk ?? 0), 0) / guesses.length,
      }));
    };
    const costs = { fight: average(encounters.hard), elite: average(encounters.elite), boss: average(encounters.boss) };
    const chance = RARE_CHANCE.fight[Math.min(run.act, 3) - 1] ?? 0;
    const card = (cardGain(run, rng, REWARD_POOL) * (1 - chance) + cardGain(run, rng, RARE_POOL) * chance) * options.lasting;
    const relic = relicGain(run, rng) * options.lasting;
    const infuse = Math.max(0, bestInfusion(run).gain) * options.lasting;
    const worth = (range: readonly [number, number]) => ((range[0] + range[1]) / 2) * options.gold;
    const healing = Math.ceil((run.maxHp * (levelRule(run.levels, 'restHeal') ?? 30)) / 100);
    // A shop turns gold into something better than it is worth anywhere else.
    const shop = Math.min(run.gold, 250) * options.gold * (run.gold >= SHOP_PRICES.card[0] ? 1 : 0);
    const known = new Map<string, number>();

    const onward = (node: MapNode, hp: number): number => {
      const next = node.next.flatMap((id) => run.map.nodes[id] ?? []);
      return next.length ? Math.max(...next.map((n) => value(n, hp))) : 0;
    };
    const fight = (node: MapNode, hp: number, cost: { hpLost: number; risk: number } | undefined, reward: number): number => {
      const { hpLost, risk } = cost ?? { hpLost: 0, risk: 0 };
      if (node.type === 'boss') return (1 - risk) * Math.max(0, hp - hpLost) * options.carry - risk * options.death;
      // Fights vary: half cost more than the average, half less.
      const spread = 3 + hpLost * 0.6;
      const after = (lost: number) => onward(node, Math.max(1, hp - Math.max(0, lost)));
      return -risk * options.death + (1 - risk) * (reward + (after(hpLost - spread) + after(hpLost + spread)) / 2);
    };
    const value = (node: MapNode, hp: number): number => {
      const h = Math.round(Math.min(hp, run.maxHp) / HP_STEP);
      const key = `${node.id}/${h}`;
      const before = known.get(key);
      if (before !== undefined) return before;
      let result: number;
      if (node.type === 'fight') result = fight(node, hp, costs.fight[h], card + worth(GOLD_REWARD.fight));
      else if (node.type === 'elite') result = fight(node, hp, costs.elite[h], card + relic + worth(GOLD_REWARD.elite));
      else if (node.type === 'boss') result = fight(node, hp, costs.boss[h], 0);
      else if (node.type === 'rest') result = Math.max(onward(node, Math.min(run.maxHp, hp + healing)), infuse + onward(node, hp));
      else result = (node.type === 'shop' ? shop : 0.5 * relic) + onward(node, hp);
      known.set(key, result);
      return result;
    };
    return value;
  }

  /** What the rest of the act is worth with this much HP, from where the run is now. */
  const ahead = (run: RunState, rng: Rng): ((hp: number) => number) => {
    const value = pathValues(run, rng);
    const next = availableNodes(run);
    return (hp) => (next.length ? Math.max(...next.map((n) => value(n, hp))) : 0);
  };

  return {
    pickNode(run, rng) {
      const value = pathValues(run, rng);
      const next = availableNodes(run).map((node) => ({ id: node.id, value: value(node, run.hp) }));
      return next.sort((a, b) => b.value - a.value)[0]?.id;
    },

    pickWeather(run, tier) {
      const { encounters } = getAct(run.act);
      const costs = run.weatherChoices.map((weather) => {
        const guesses = model.guess(run, weather, tier === 'fight' ? encounters.hard : encounters[tier], [run.hp]).flat();
        return { weather, cost: guesses.reduce((sum, g) => sum + costOf(g), 0) };
      });
      return costs.sort((a, b) => a.cost - b.cost)[0]?.weather;
    },

    pickReward: (run, choices, _, distilled = []) => {
      const card = best(run, choices, (id) => withCard(run, id));
      const brew = best(run, distilled, (id) => withCard(run, id));
      const saved = run.distills >= MAX_DISTILLS ? 0 : options.distill;
      if (brew.gain > 0 && brew.gain - Math.max(0, card.gain) > saved) return brew.item;
      return card.gain > 0 ? card.item : undefined;
    },

    pickBossRelic: (run, ids) => best(run, ids, (id) => withRelic(run, id)).item,

    visitShop(run) {
      const shop = run.shop;
      if (!shop) return;
      // Gold left over at the end of the last act is worth nothing.
      const rate = run.act === LAST_ACT ? options.gold / 2 : options.gold;
      for (let bought = 0; bought < 10; bought++) {
        const now = futureCost(run);
        const offers: { gain: number; buy: () => { ok: boolean } }[] = [];
        const offer = (price: number, after: () => RunState, buy: () => { ok: boolean }) => {
          if (price <= run.gold) offers.push({ gain: now - futureCost(after()) - price * rate, buy });
        };
        shop.cards.forEach((item, i) => item.sold || offer(item.price, () => withCard(run, item.id), () => buyCard(run, i)));
        shop.relics.forEach((item, i) => item.sold || offer(item.price, () => withRelic(run, item.id), () => buyRelic(run, i)));
        shop.sky.forEach((item, i) => item.sold || offer(item.price, () => changed(run, { sky: [...run.sky, item.id] }), () => buySky(run, i)));
        shop.potions.forEach((item, i) => {
          // A potion helps once, not in every fight.
          if (item.sold || run.potions.length >= beltSize(run) || item.price > run.gold) return;
          offers.push({ gain: 5 - item.price * rate, buy: () => buyPotion(run, i) });
        });
        if (!shop.removalUsed && run.deck.length > 5) {
          const { item, gain } = bestRemoval(run);
          if (item !== undefined && shop.removalPrice <= run.gold) {
            offers.push({ gain: gain - shop.removalPrice * rate, buy: () => removeCard(run, item) });
          }
        }
        const top = offers.sort((a, b) => b.gain - a.gain)[0];
        if (!top || top.gain <= 0 || !top.buy().ok) break;
      }
    },

    visitRest(run, rng) {
      const value = ahead(run, rng);
      const infusion = bestInfusion(run);
      const healed = value(run.hp + restHealAmount(run)) - value(run.hp);
      const tunable = run.deck.flatMap((card, i) => (canTune(card) ? [i] : []));
      const [first] = tunable;
      const tuning = first === undefined ? 0 : infusion.gain * TUNING;
      if (healed >= Math.max(infusion.gain, tuning, 0) * options.lasting) rest(run);
      else if (first !== undefined) tuneCard(run, rng.pick(tunable));
      else if (infusion.item) infuseCard(run, infusion.item.index, infusion.item.element);
    },

    events(run, rng) {
      const value = ahead(run, rng);
      const now = value(run.hp);
      const worth = (o: EventOutcome): number => {
        const gain = outcomeGain(o);
        return LASTING_OUTCOMES.includes(o.type) ? gain * options.lasting : gain;
      };
      const outcomeGain = (o: EventOutcome): number => {
        switch (o.type) {
          case 'heal':
            return value(Math.min(run.maxHp, run.hp + o.amount)) - now;
          case 'loseHp':
            return value(run.hp - o.amount) - now;
          case 'maxHp':
            return futureCost(run) - futureCost(changed(run, { maxHp: run.maxHp + o.amount })) + o.amount * 0.5;
          case 'gold':
            return o.amount * options.gold;
          case 'relic':
            return relicGain(run, rng);
          case 'potion':
            return 5;
          case 'learn':
            return 0;
          case 'infuse':
            return bestInfusion(run, [o.element]).gain;
          case 'removeCard':
            return bestRemoval(run).gain;
          case 'swapCard':
            return bestRemoval(run).gain + cardGain(run, rng, REWARD_POOL, 1);
          case 'rareCard':
            return cardGain(run, rng, RARE_POOL, o.choices);
          case 'removeSky':
            return Math.max(0, bestChart(run).gain);
          case 'chooseSky':
            return 0.5;
          case 'eliteFight': {
            const guesses = guess(run, getAct(run.act).encounters.elite, [run.hp]).flat();
            const mean = (pick: (g: (typeof guesses)[number]) => number) => guesses.reduce((sum, g) => sum + pick(g), 0) / guesses.length;
            const cost = now - value(Math.max(1, run.hp - mean((g) => g.hpLost)));
            return (relicGain(run, rng) + cardGain(run, rng, REWARD_POOL)) * options.lasting - cost - mean((g) => g.risk) * options.death;
          }
        }
      };
      const total = (option: EventOption) => option.outcomes.reduce((sum, o) => sum + worth(o), 0);
      return {
        choose: (all) => all.map((option) => ({ option, gain: total(option) })).reduce((a, b) => (b.gain > a.gain ? b : a)).option,
        card: (indices) => {
          const pick = pendingPick(run);
          const infusion = pick?.type === 'infuse' ? best(run, indices, (i) => withInfusion(run, i, pick.element)) : bestRemoval(run, indices);
          return infusion.item ?? indices[0] ?? 0;
        },
        sky: (ids) => {
          if (pendingPick(run)?.type === 'removeSky') return bestChart(run).item ?? 0;
          return ids.indexOf(best(run, ids, (id) => changed(run, { sky: [...run.sky, id] })).item ?? '');
        },
        reward: (ids) => ids.indexOf(best(run, ids, (id) => withCard(run, id)).item ?? ''),
      };
    },
  };
}

/** The strongest player: plans the run with the trained fight model (and fights as told, see expertplay.ts). */
export function trainedPolicy(): RunPolicy {
  return plannedPolicy(new FightModel(trained));
}
