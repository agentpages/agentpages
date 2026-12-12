import { TooMuch } from "./too-much.js";

/** What reading HTML goes into, and how to need less of it. */
const WORK = {
  elements: "its elements. Send fewer slides at once",
  css: "its CSS. Write fewer rules and shorter values",
  selectors: "trying its rules on its elements. Write fewer and shorter selectors, such as one class, and no ~",
  values: "the values that its rules give its elements. Set fewer properties by rules that reach many elements",
  variables: "its variables. Set them once, on :root, and none by others",
  classes: "its classes. Give an element the few that rules are for",
} as const;

type Work = keyof typeof WORK;

/** What takes about a tenth of a second. Thirty full slides need less. */
const MOST_STEPS = 400_000;

/** How much work some HTML may cause, whatever is in it: a step is a rule that is tried on an element, and what takes longer is several. */
export class Budget {
  readonly #spent: Record<Work, number> = { elements: 0, css: 0, selectors: 0, values: 0, variables: 0, classes: 0 };
  #left = MOST_STEPS;

  spend(work: Work, steps: number): void {
    this.#spent[work] += steps;
    this.#left -= steps;
    if (this.#left < 0) throw new TooMuch(`Reading this takes too much work, most of it for ${this.#most()}`);
  }

  #most(): string {
    const [first] = (["elements", "css", "selectors", "values", "variables", "classes"] as const).toSorted((one, other) => this.#spent[other] - this.#spent[one]);
    return WORK[first ?? "elements"];
  }
}
