/** The numbers along the side of a chart. */
export interface Scale {
  low: number;
  high: number;
  ticks: number[];
}

/** The round number that parts a span into at most five steps. */
const stepOf = (span: number): number => {
  const power = 10 ** Math.floor(Math.log10(span / 4));
  return ([1, 2, 5].find((times) => span / (times * power) <= 5) ?? 10) * power;
};

/** Covers some numbers, and 0, with round ends. A range that was given stays as it is. */
export const scaleOf = (numbers: readonly number[], range: readonly [number, number] | undefined): Scale => {
  const [least, most] = range ?? [Math.min(0, ...numbers), Math.max(0, ...numbers)];
  const step = stepOf(most > least ? most - least : 1);
  const low = range === undefined ? Math.floor(least / step) * step : least;
  const high = range === undefined ? Math.max(Math.ceil(most / step) * step, low + step) : most;
  return { low, high, ticks: Array.from({ length: Math.floor((high - low) / step + 1e-6) + 1 }, (_, at) => low + at * step) };
};
