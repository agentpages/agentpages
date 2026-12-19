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

/** Covers some numbers, and 0, with round ends. A range that was given stays as it is. Ends that are the same are 1 apart. */
export const scaleOf = (numbers: readonly number[], range: readonly [number, number] | undefined): Scale => {
  const [least, top] = range ?? [Math.min(0, ...numbers), Math.max(0, ...numbers)];
  const most = top > least ? top : least + 1;
  const step = stepOf(most - least);
  const [low, high] = range === undefined ? [Math.floor(least / step) * step, Math.ceil(most / step) * step] : [least, most];
  return { low, high, ticks: Array.from({ length: Math.floor((high - low) / step + 1e-6) + 1 }, (_, at) => low + at * step) };
};
