import type { Place } from "./faults.js";

const START: Place = { line: 1, column: 1 };

/** The HTML asks for more than is ever read. It is thrown, for nothing after it is read either. */
export class TooMuch extends Error {
  readonly place: Place;

  constructor(message: string, place?: Place) {
    super(message);
    this.place = place ?? START;
  }
}
