import type { Place } from "../faults/faults.js";

const startsIn = (text: string): number[] => [0, ...[...text.matchAll(/\n/gu)].map(({ index }) => index + 1)];

/** The line and the column of every place in a text. */
export class Lines {
  readonly #starts: number[];

  constructor(text: string) {
    this.#starts = startsIn(text);
  }

  at(offset: number): Place {
    const after = this.#starts.findLastIndex((start) => start <= offset);
    return { line: after + 1, column: offset - (this.#starts[after] ?? 0) + 1 };
  }
}
