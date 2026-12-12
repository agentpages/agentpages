import type { Place } from "./faults.js";

/** The HTML asks for more than is ever read. It is thrown, for nothing after it is read either. */
export class TooMuch extends Error {
  readonly place: Place;

  constructor(message: string, place: Place = { line: 1, column: 1 }) {
    super(message);
    this.place = place;
  }
}

/** As many as a deck of hundreds of slides needs, and a fraction of a second. */
const MOST_STEPS = 4_000_000;

/** How much work some HTML may cause, whatever is in it: each rule tried on an element is a step, and each part that a variable stands for. */
export class Budget {
  #left = MOST_STEPS;

  spend(steps: number): void {
    this.#left -= steps;
    if (this.#left < 0) throw new TooMuch("This takes too long to read. Send fewer slides at once, with fewer and shorter selectors and variables");
  }
}
