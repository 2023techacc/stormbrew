import { MAX_STORM_LEVEL } from '../data/storms';
import { runFloor, type RunState } from './run';

/** How many finished runs the history keeps. */
export const MAX_RECENT = 8;

/** One finished run, as the Records screen lists it. */
export interface RunRecord {
  won: boolean;
  stormLevel: number;
  /** The floor it ended on, counted from the start of the run. */
  floor: number;
  /** When it ended (milliseconds since 1970). */
  endedAt: number;
}

/** What the player has achieved over all their finished runs. Plain data for saving. */
export interface Records {
  runs: number;
  wins: number;
  fightsWon: number;
  bestFloor: number;
  /** The highest storm level won, or null before the first win. */
  bestStorm: number | null;
  /** The latest runs, newest first. */
  recent: RunRecord[];
}

export function createRecords(): Records {
  return { runs: 0, wins: 0, fightsWon: 0, bestFloor: 0, bestStorm: null, recent: [] };
}

/** The highest storm level the player may choose: one above the highest they have won. */
export function unlockedStorm(records: Records): number {
  return records.bestStorm === null ? 0 : Math.min(records.bestStorm + 1, MAX_STORM_LEVEL);
}

/** The level to suggest for the next run: the last run's, or after a win the one above it. */
export function suggestedStorm(records: Records): number {
  const last = records.recent[0];
  if (!last) return unlockedStorm(records);
  return Math.min(last.stormLevel + (last.won ? 1 : 0), unlockedStorm(records));
}

/** Adds a finished run. Returns the storm level it unlocked, if any. */
export function recordRun(records: Records, run: RunState, endedAt: number): number | undefined {
  if (run.status === 'playing') throw new Error('The run is not over');
  const before = unlockedStorm(records);
  const won = run.status === 'won';
  const floor = runFloor(run);
  records.runs += 1;
  records.fightsWon += run.fightsWon;
  records.bestFloor = Math.max(records.bestFloor, floor);
  if (won) {
    records.wins += 1;
    records.bestStorm = Math.max(records.bestStorm ?? 0, run.stormLevel);
  }
  records.recent = [{ won, stormLevel: run.stormLevel, floor, endedAt }, ...records.recent].slice(0, MAX_RECENT);
  const after = unlockedStorm(records);
  return after > before ? after : undefined;
}

const count = (value: unknown): number => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0);

/** Reads saved records; anything missing or unreadable starts from zero. */
export function parseRecords(text: string | null): Records {
  try {
    const data = (text ? JSON.parse(text) : null) as Partial<Record<keyof Records, unknown>> | null;
    if (!data || typeof data !== 'object') return createRecords();
    const recent = Array.isArray(data.recent) ? (data.recent as (Partial<RunRecord> | null)[]) : [];
    return {
      runs: count(data.runs),
      wins: count(data.wins),
      fightsWon: count(data.fightsWon),
      bestFloor: count(data.bestFloor),
      bestStorm: Number.isInteger(data.bestStorm) ? Math.min(count(data.bestStorm), MAX_STORM_LEVEL) : null,
      recent: recent
        .flatMap((r) =>
          r && typeof r === 'object'
            ? [
                {
                  won: r.won === true,
                  stormLevel: Math.min(count(r.stormLevel), MAX_STORM_LEVEL),
                  floor: count(r.floor),
                  endedAt: count(r.endedAt),
                },
              ]
            : [],
        )
        .slice(0, MAX_RECENT),
    };
  } catch {
    return createRecords();
  }
}
