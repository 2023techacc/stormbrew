import { FEATURE_NAMES, HP_AT, enemiesFeature, runFeatures, type RunLike } from './fightFeatures';

/** A trained model as tests/training/trainFights.py writes it: a small neural network. */
export interface FightModelData {
  names: string[];
  /** One row for each hidden unit: a weight for each feature. */
  w1: number[][];
  b1: number[];
  w2: number[][];
  b2: number[];
  /** Two rows: HP lost, and the odds (logit) of losing the fight. */
  w3: number[][];
  b3: number[];
}

export interface FightGuess {
  hpLost: number;
  /** The chance of losing the fight. */
  risk: number;
}

const relu = (n: number) => (n > 0 ? n : 0);

/** Predicts what fights will cost a run, without playing them. */
export class FightModel {
  constructor(private readonly data: FightModelData) {
    if (data.names.join() !== FEATURE_NAMES.join()) {
      throw new Error('The fight model was trained on other content or rules: train it again (tests/training/README.md)');
    }
  }

  /** What each of these encounters would cost this run, starting them with each of these HP. */
  guess(run: RunLike, encounters: readonly (readonly string[])[], hps: readonly number[] = [run.hp]): FightGuess[][] {
    const { w1, b1 } = this.data;
    const x = runFeatures(run);
    x[HP_AT] = 0;
    const filled = [...x.keys()].filter((i) => x[i] !== 0);
    // The run's part of the first layer is the same for every encounter and HP.
    const base = w1.map((row, h) => filled.reduce((sum, i) => sum + (row[i] ?? 0) * (x[i] ?? 0), b1[h] ?? 0));
    return encounters.map((enemies) => {
      const enemiesAt = enemiesFeature(enemies);
      return hps.map((hp) => this.output(base.map((v, h) => relu(v + (w1[h]?.[enemiesAt] ?? 0) + ((w1[h]?.[HP_AT] ?? 0) * hp) / 40))));
    });
  }

  private output(hidden: readonly number[]): FightGuess {
    const { w2, b2, w3, b3 } = this.data;
    const layer = (w: number[][], b: number[], input: readonly number[]) =>
      w.map((row, i) => row.reduce((sum, weight, j) => sum + weight * (input[j] ?? 0), b[i] ?? 0));
    const [cost = 0, odds = 0] = layer(w3, b3, layer(w2, b2, hidden).map(relu));
    return { hpLost: Math.max(0, cost), risk: 1 / (1 + Math.exp(-odds)) };
  }
}

