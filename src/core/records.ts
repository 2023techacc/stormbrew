import { LADDER_IDS, NO_LEVELS, maxLevel, type LadderId, type Levels } from '../data/levels';
import { runFloor, type RunState } from './run';

/** How many finished runs the history keeps. */
export const MAX_RECENT = 8;

/** One finished run, as the Records screen lists it. */
export interface RunRecord {
  won: boolean;
  levels: Levels;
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
  /** The highest level won on each ladder, or null before the first win. */
  best: Levels | null;
  /** The latest runs, newest first. */
  recent: RunRecord[];
}

export function createRecords(): Records {
  return { runs: 0, wins: 0, fightsWon: 0, bestFloor: 0, best: null, recent: [] };
}

/** Levels made ladder by ladder. */
const eachLadder = (level: (id: LadderId) => number): Levels => ({
  storm: level('storm'),
  rain: level('rain'),
  heatwave: level('heatwave'),
  snow: level('snow'),
});

/** The highest level the player may choose on each ladder: one above the highest they have won there. */
export function unlockedLevels(records: Records): Levels {
  const { best } = records;
  return best ? eachLadder((id) => Math.min(best[id] + 1, maxLevel(id))) : { ...NO_LEVELS };
}

/** The levels to suggest for the next run: the last run's. */
export function suggestedLevels(records: Records): Levels {
  const last = records.recent[0]?.levels ?? NO_LEVELS;
  const unlocked = unlockedLevels(records);
  return eachLadder((id) => Math.min(last[id], unlocked[id]));
}

/** Adds a finished run. Returns the new level of each ladder where it unlocked one. */
export function recordRun(records: Records, run: RunState, endedAt: number): Partial<Levels> {
  if (run.status === 'playing') throw new Error('The run is not over');
  const before = unlockedLevels(records);
  const won = run.status === 'won';
  const floor = runFloor(run);
  records.runs += 1;
  records.fightsWon += run.fightsWon;
  records.bestFloor = Math.max(records.bestFloor, floor);
  if (won) {
    const best = records.best ?? NO_LEVELS;
    records.wins += 1;
    records.best = eachLadder((id) => Math.max(best[id], run.levels[id]));
  }
  records.recent = [{ won, levels: { ...run.levels }, floor, endedAt }, ...records.recent].slice(0, MAX_RECENT);
  const after = unlockedLevels(records);
  return Object.fromEntries(LADDER_IDS.filter((id) => after[id] > before[id]).map((id) => [id, after[id]]));
}

const count = (value: unknown): number => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0);

function parseLevels(value: unknown): Levels {
  const data = (value && typeof value === 'object' ? value : {}) as Partial<Record<LadderId, unknown>>;
  return eachLadder((id) => Math.min(count(data[id]), maxLevel(id)));
}

/** Records from before the other ladders only had storm levels. */
type SavedRun = Partial<Record<keyof RunRecord | 'stormLevel', unknown>> | null;
type SavedRecords = Partial<Record<keyof Records | 'bestStorm', unknown>> | null;

/** Reads saved records; anything missing or unreadable starts from zero. */
export function parseRecords(text: string | null): Records {
  try {
    const data = (text ? JSON.parse(text) : null) as SavedRecords;
    if (!data || typeof data !== 'object') return createRecords();
    const best = data.best ?? (Number.isInteger(data.bestStorm) ? { storm: data.bestStorm } : null);
    return {
      runs: count(data.runs),
      wins: count(data.wins),
      fightsWon: count(data.fightsWon),
      bestFloor: count(data.bestFloor),
      best: best && typeof best === 'object' ? parseLevels(best) : null,
      recent: (Array.isArray(data.recent) ? (data.recent as SavedRun[]) : [])
        .flatMap((r) =>
          r && typeof r === 'object'
            ? [
                {
                  won: r.won === true,
                  levels: parseLevels(r.levels ?? { storm: r.stormLevel }),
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
