import { describe, expect, it } from 'vitest';
import { autoplayRun } from './helpers/autoplay';
import { NO_LEVELS } from '../src/data/levels';
import { smartRun } from './helpers/smartplay';

/**
 * A guard against big balance slips. The full report is `npm run balance`
 * (200 three-act runs, per-encounter numbers); this plays a few runs and
 * checks a good player can win without levels but seldom with many, and that
 * playing well matters.
 */
describe('balance', () => {
  it('a good player can win, and random play almost never does', () => {
    const runs = 20;
    const smartWins = Array.from({ length: runs }, (_, i) => smartRun(i + 1).stats.won).filter(Boolean).length;
    const randomWins = Array.from({ length: runs }, (_, i) => autoplayRun(i + 1, { distill: true }).status === 'won').filter(
      Boolean,
    ).length;
    console.log(`balance: the heuristic player won ${smartWins}/${runs}, random play won ${randomWins}/${runs}`);
    expect(smartWins).toBeGreaterThanOrEqual(runs * 0.2);
    expect(randomWins).toBeLessThanOrEqual(runs * 0.05);
  }, 120_000);

  // Runs without levels may be easy (PLAN.md §12.18): the heuristic player wins about 98% of them, and 12% with every weather at 5.
  it('every weather at level 5 is hard', () => {
    const levels = { ...NO_LEVELS, storm: 5, rain: 5, heatwave: 5, snow: 5 };
    const wins = Array.from({ length: 20 }, (_, i) => smartRun(i + 1, levels).stats.won).filter(Boolean).length;
    expect(wins).toBeLessThanOrEqual(10);
  }, 120_000);

  it('every weather at level 10 is nearly out of reach', () => {
    const hardest = { ...NO_LEVELS, storm: 10, rain: 10, heatwave: 10, snow: 10 };
    const wins = Array.from({ length: 20 }, (_, i) => smartRun(i + 1, hardest).stats.won).filter(Boolean).length;
    expect(wins).toBeLessThanOrEqual(1);
  }, 120_000);
});
