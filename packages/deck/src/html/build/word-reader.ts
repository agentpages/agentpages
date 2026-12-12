import type { Making } from "./making.js";
import type { Wording } from "./words.js";

/** Reads something that holds words in a shape of its own. */
export abstract class WordReader {
  protected readonly making: Making;
  protected readonly wording: Wording;

  constructor(making: Making, wording: Wording) {
    this.making = making;
    this.wording = wording;
  }
}
