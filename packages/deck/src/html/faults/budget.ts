import { TooMuch } from "./too-much.js";

/** As many as a deck of hundreds of slides needs, and a second or two. */
const MOST_STEPS = 4_000_000;

/** How much work some HTML may cause, whatever is in it: a step is a rule that is tried on an element, and what takes longer is several. */
export class Budget {
  #left = MOST_STEPS;

  spend(steps: number): void {
    this.#left -= steps;
    if (this.#left < 0) throw new TooMuch("This takes too long to read. Send fewer slides at once, with fewer and shorter selectors and variables");
  }
}
