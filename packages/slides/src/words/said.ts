import { type HeldIn, type HeldWords, type Slide, wordsOn } from "@agentpages/deck";

const isSame = (one: HeldWords | undefined, other: HeldWords): one is HeldWords =>
  one?.notes === other.notes && one.contents.size === other.contents.size && [...other.contents].every(([id, content]) => one.contents.get(id) === content);

/** What the slides of a deck hold, as its documents say it. */
export class SaidWords {
  readonly #held: HeldIn;
  readonly #said = new Map<string, HeldWords>();

  constructor(held: HeldIn) {
    this.#held = held;
  }

  /** What a slide holds: the same object until that changes. */
  on(id: string, { elements }: Pick<Slide, "elements">): HeldWords {
    const [said, now] = [this.#said.get(id), wordsOn(this.#held, { id, elements })];
    if (isSame(said, now)) return said;
    this.#said.set(id, now);
    return now;
  }
}
