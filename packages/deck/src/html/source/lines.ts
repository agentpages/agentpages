import type { Place } from "../faults/faults.js";

const startsIn = (text: string): number[] => [0, ...Array.from(text.matchAll(/\n/gu), ({ index }) => index + 1)];

/** The line and the column of every place in a text. */
export class Lines {
  readonly #starts: number[];

  constructor(text: string) {
    this.#starts = startsIn(text);
  }

  at(offset: number): Place {
    let [first, after] = [0, this.#starts.length];
    while (after - first > 1) {
      const middle = Math.floor((first + after) / 2);
      if ((this.#starts[middle] ?? 0) <= offset) first = middle;
      else after = middle;
    }
    return { line: first + 1, column: offset - (this.#starts[first] ?? 0) + 1 };
  }
}
