import type { WeatherId } from '../../src/core/types';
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

/** The numbers a unit needs, without its zeros: networks side by side share none of their units. */
interface Row {
  from: Int32Array;
  weights: Float64Array;
  bias: number;
}

/** Predicts what fights will cost a run, without playing them. */
export class FightModel {
  /** For each feature, its weight in every unit of the first layer. */
  private readonly columns: Float64Array[];
  private readonly later: [second: Row[], out: Row[]];

  constructor(private readonly data: FightModelData) {
    if (data.names.join() !== FEATURE_NAMES.join()) {
      throw new Error('The fight model was trained on other content or rules: train it again (tests/training/README.md)');
    }
    this.columns = data.names.map((_, i) => Float64Array.from(data.w1, (row) => row[i] ?? 0));
    const rows = (w: number[][], b: number[]): Row[] =>
      w.map((row, i) => {
        const from = Int32Array.from([...row.keys()].filter((j) => row[j] !== 0));
        return { from, weights: Float64Array.from(from, (j) => row[j] ?? 0), bias: b[i] ?? 0 };
      });
    this.later = [rows(data.w2, data.b2), rows(data.w3, data.b3)];
  }

  /** What each of these encounters would cost this run in this weather, starting them with each of these HP. */
  guess(run: RunLike, weather: WeatherId, encounters: readonly (readonly string[])[], hps: readonly number[] = [run.hp]): FightGuess[][] {
    const x = runFeatures(run, weather);
    x[HP_AT] = 0;
    // The run's part of the first layer is the same for every encounter and HP.
    const base = Float64Array.from(this.data.b1);
    x.forEach((value, i) => {
      if (value !== 0) this.add(base, i, value);
    });
    return encounters.map((enemies) => {
      const against = this.add(base.slice(), enemiesFeature(enemies), 1);
      return hps.map((hp) => this.output(this.add(against.slice(), HP_AT, hp / 40)));
    });
  }

  /** Adds a feature with this value to the first layer. */
  private add(layer: Float64Array, feature: number, value: number): Float64Array {
    const column = this.columns[feature];
    if (column) for (let h = 0; h < layer.length; h++) layer[h] = (layer[h] as number) + (column[h] as number) * value;
    return layer;
  }

  private output(first: Float64Array): FightGuess {
    // Units below 0 pass nothing on.
    const layer = (rows: Row[], input: Float64Array) => {
      const out = new Float64Array(rows.length);
      rows.forEach(({ from, weights, bias }, i) => {
        let sum = bias;
        for (let j = 0; j < from.length; j++) {
          const value = input[from[j] as number] as number;
          if (value > 0) sum += (weights[j] as number) * value;
        }
        out[i] = sum;
      });
      return out;
    };
    const [cost = 0, odds = 0] = layer(this.later[1], layer(this.later[0], first));
    return { hpLost: Math.max(0, cost), risk: 1 / (1 + Math.exp(-odds)) };
  }
}
