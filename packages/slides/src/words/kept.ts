import { type HeldWords, type Slide, type StoredWords, wordsOn } from "@agentpages/deck";
import { storedIn } from "./words.js";

const isSame = (one: HeldWords | undefined, other: HeldWords): one is HeldWords =>
  one?.notes === other.notes && one.contents.size === other.contents.size && [...other.contents].every(([id, content]) => one.contents.get(id) === content);

/** The documents of `WORDS` that a view has. */
export class KeptWords {
  readonly #stored = new Map<string, StoredWords>();
  readonly #said = new Map<string, HeldWords>();

  /** What a slide holds: the same object until that changes. */
  on(id: string, { elements }: Pick<Slide, "elements">): HeldWords {
    const [said, now] = [this.#said.get(id), wordsOn(this.#stored, { id, elements })];
    if (isSame(said, now)) return said;
    this.#said.set(id, now);
    return now;
  }

  take(id: string, data: Record<string, unknown>): void {
    const now = storedIn(data);
    if (now === undefined) this.drop(id);
    else if (JSON.stringify(this.#stored.get(id)) !== JSON.stringify(now)) this.#stored.set(id, now);
  }

  drop(id: string): void {
    this.#stored.delete(id);
  }

  add(id: string, words: StoredWords): void {
    this.#stored.set(id, words);
  }
}
