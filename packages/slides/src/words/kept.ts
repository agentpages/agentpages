import { type Contents, EMPTY_WORDS, type NewWords, type WordsOfSlide, wordsIn } from "./words.js";

const isSame = (one: WordsOfSlide, other: WordsOfSlide): boolean => JSON.stringify([...one.contents, one.notes]) === JSON.stringify([...other.contents, other.notes]);

/** What the slides of a deck have in `WORDS`. What was added here stays, also while a document arrives that was written before it. */
export class KeptWords {
  readonly #held = new Map<string, WordsOfSlide>();
  readonly #added = new Map<string, Contents>();

  /** The same object until it changes. */
  of(slide: string): WordsOfSlide {
    return this.#held.get(slide) ?? EMPTY_WORDS;
  }

  take(slide: string, data: Record<string, unknown>): void {
    const { contents, notes } = wordsIn(data);
    const now = { contents: new Map([...(this.#added.get(slide) ?? []), ...contents]), notes };
    if (!isSame(this.of(slide), now)) this.#held.set(slide, now);
  }

  drop(slide: string): void {
    this.#held.delete(slide);
  }

  /** Drops what slides have that are not among some, unless something was added to them here. */
  keepOnly(slides: ReadonlySet<string>): void {
    for (const slide of this.#held.keys()) if (!slides.has(slide) && !this.#added.has(slide)) this.drop(slide);
  }

  add(slide: string, { contents: added, notes: noted = [] }: NewWords): WordsOfSlide {
    this.#added.set(slide, new Map([...(this.#added.get(slide) ?? []), ...added]));
    const { contents, notes } = this.of(slide);
    const now = { contents: new Map([...contents, ...added]), notes: [...notes, ...noted] };
    this.#held.set(slide, now);
    return now;
  }
}
