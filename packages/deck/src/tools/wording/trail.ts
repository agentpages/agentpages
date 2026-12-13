import { hunksBetween } from "@agentpages/prose";
import type { Holder, TextPlace } from "./parts.js";
import type { WordRange } from "./runs.js";

/** What went at a place and what came there: letters of one text, or whole texts of an element when none is named. */
interface Shift {
  text?: number;
  from: number;
  gone: number;
  come: number;
}

const keyOf = ({ slide, element }: Holder): string => element ?? slide;

/** Where a place is after something before it changed, or nothing when that was it. */
const shifted = (place: number, { from, gone, come }: Shift): number | undefined => {
  if (place < from) return place;
  return place < from + gone ? undefined : place + come - gone;
};

const movedBy = (place: WordRange & { at: number }, shift: Shift): (WordRange & { at: number }) | undefined => {
  if (shift.text === undefined) {
    const at = shifted(place.at, shift);
    return at === undefined ? undefined : { ...place, at };
  }
  if (shift.text !== place.at || shift.from >= place.to) return place;
  const from = shift.from > place.from ? undefined : shifted(place.from, shift);
  return from === undefined ? undefined : { ...place, from, to: from + place.to - place.from };
};

/** How the ops of an edit moved the words of each element and of notes, so that one can be found where it was before them. */
export class Trail {
  readonly #shifts = new Map<string, Shift[]>();

  /** Notes that texts of an element went, and others came in their place. */
  texts(holder: Holder, shift: Omit<Shift, "text">): void {
    this.#note(holder, shift);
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

  #note(holder: Holder, shift: Shift): void {
    const key = keyOf(holder);
    this.#shifts.set(key, [...(this.#shifts.get(key) ?? []), shift]);
  }
}
