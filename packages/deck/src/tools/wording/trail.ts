import { hunksBetween } from "@agentpages/prose";
import type { TableAxis } from "./grid.js";
import type { Holder, TextPlace } from "./parts.js";
import type { WordRange } from "./runs.js";

/** What went at a place and what came there: letters of one text, or whole texts of an element when none is named. */
interface Shift {
  text?: number;
  from: number;
  gone: number;
  come: number;
}

/** What became of the cells of a table: the number each has now, by the one it had. */
interface Moved {
  cells: ReadonlyMap<number, number>;
}

type LineShift = Omit<Shift, "text">;

interface LinesOf {
  element: string;
  axis: TableAxis;
}

const lineKey = ({ element, axis }: LinesOf): string => `${element}/${axis}`;

const keyOf = ({ slide, element }: Holder): string => element ?? slide;

/** Where a place is after something before it changed, or nothing when that was it. */
const shifted = (place: number, { from, gone, come }: LineShift): number | undefined => {
  if (place < from) return place;
  return place < from + gone ? undefined : place + come - gone;
};

/** Where a whole text is after something that moves whole texts. */
const textAfter = (at: number, shift: Shift | Moved): number | undefined => ("cells" in shift ? shift.cells.get(at) : shifted(at, shift));

const movedBy = (place: WordRange & { at: number }, shift: Shift | Moved): (WordRange & { at: number }) | undefined => {
  if ("cells" in shift || shift.text === undefined) {
    const at = textAfter(place.at, shift);
    return at === undefined ? undefined : { ...place, at };
  }
  if (shift.text !== place.at || shift.from >= place.to) return place;
  const from = shift.from > place.from ? undefined : shifted(place.from, shift);
  return from === undefined ? undefined : { ...place, from, to: from + place.to - place.from };
};

/** How the ops of an edit moved the words of each element and of notes, so that one can be found where it was before them. */
export class Trail {
  readonly #shifts = new Map<string, (Shift | Moved)[]>();
  readonly #lines = new Map<string, LineShift[]>();

  /** Notes that texts of an element went, and others came in their place. */
  texts(holder: Holder, shift: Omit<Shift, "text">): void {
    this.#note(holder, shift);
  }

  /** Notes which numbers the cells of a table have now. */
  cells(holder: Holder, cells: ReadonlyMap<number, number>): void {
    this.#note(holder, { cells });
  }

  /** Notes that rows or columns of a table went or came. */
  lines(of: LinesOf, shift: LineShift): void {
    this.#lines.set(lineKey(of), [...this.#linesOf(of), shift]);
  }

  /** Where a row or a column is now, or nothing when it is gone. */
  line(of: LinesOf, at: number): number | undefined {
    return this.#linesOf(of).reduce<number | undefined>((place, shift) => (place === undefined ? undefined : shifted(place, shift)), at);
  }

  /** Where the place between two rows or columns is now: after all that came there. */
  gap(of: LinesOf, at: number): number {
    return this.#linesOf(of).reduce((place, shift) => shifted(place, shift) ?? shift.from, at);
  }

  /** How many rows or columns there were, of the number there is now. */
  countBefore(of: LinesOf, now: number): number {
    return this.#linesOf(of).reduce((count, { gone, come }) => count + gone - come, now);
  }

  /** Forgets an element that is written anew: what is in it counts from there. */
  forget(element: string): void {
    this.#shifts.delete(element);
    for (const axis of ["row", "col"] as const) this.#lines.delete(lineKey({ element, axis }));
  }

  /** Notes that some letters of a text are others now. */
  letters(part: TextPlace, { was, now, from, to }: WordRange & { was: string; now: string }): void {
    const end = now.length - was.length + to;
    const letters = [was.slice(from, to), now.slice(from, Math.max(from, end))].map((text) => text.split(""));
    const hunks = end < from ? [{ was: 0, gone: to - from, come: end - from }] : hunksBetween(letters[0] ?? [], letters[1] ?? []);
    for (const hunk of hunks.toReversed()) this.#note(part, { text: part.at, from: from + hunk.was, gone: hunk.gone, come: hunk.come });
  }

  /** Where some letters of a text are now, or nothing when an op wrote them anew. */
  follow(part: TextPlace & WordRange): (WordRange & { at: number }) | undefined {
    const start: (WordRange & { at: number }) | undefined = { at: part.at, from: part.from, to: part.to };
    return (this.#shifts.get(keyOf(part)) ?? []).reduce<typeof start | undefined>((place, shift) => place && movedBy(place, shift), start);
  }

  #linesOf(of: LinesOf): LineShift[] {
    return this.#lines.get(lineKey(of)) ?? [];
  }

  #note(holder: Holder, shift: Shift | Moved): void {
    const key = keyOf(holder);
    this.#shifts.set(key, [...(this.#shifts.get(key) ?? []), shift]);
  }
}
