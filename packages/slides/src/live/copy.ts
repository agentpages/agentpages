import type { State } from "@agentpages/client";
import { type DeckReading, readDeck, readSlide, type Slide, type SlideReading, WORDS } from "@agentpages/deck";
import { type Change, DECK, type Document } from "@agentpages/protocol";
import { type Contents, contentsIn, NO_WORDS } from "../words/words.js";
import { LiveReading } from "./reading.js";

type Named = Pick<Document, "collection" | "id">;

type Held = LiveReading<DeckReading> | LiveReading<SlideReading>;

/** What a view has of the documents of a deck. */
export class Copy {
  /** The last commit it has taken. */
  seq: number;
  readonly #state: State;
  readonly #decks = new Map<string, LiveReading<DeckReading>>();
  readonly #slides = new Map<string, LiveReading<SlideReading>>();
  readonly #words = new Map<string, Contents>();

  constructor(state: State, seq = 0) {
    this.#state = state;
    this.seq = seq;
  }

  /** Whether every live document was read. */
  get isRead(): boolean {
    return [...this.#decks.values(), ...this.#slides.values()].every(({ isRead }) => isRead);
  }

  deck(id: string): DeckReading | undefined {
    return this.#decks.get(id)?.says;
  }

  slide(id: string): Slide | undefined {
    return this.#slides.get(id)?.says.slide;
  }

  contents(id: string): Contents {
    return this.#words.get(id) ?? NO_WORDS;
  }

  /** Takes a document as it is. Resolves with whether it could be read. */
  add(document: Document): Promise<boolean> {
    const { collection, id, revision, data } = document;
    if (collection !== WORDS) return this.#made(document).open(this.#state.live({ collection, id }), revision);
    this.#words.set(id, contentsIn(data));
    return Promise.resolve(true);
  }

  /** Takes a change of a document. Resolves with whether the document could be read, if this is the first of it. Only a live one has an update (LIVE-7). */
  change({ collection, id, document, update }: Change): Promise<boolean> {
    const held = (collection === DECK ? this.#decks : this.#slides).get(id);
    if (update !== undefined && held !== undefined) held.merge(update);
    else if (document === null) this.#words.delete(id);
    else return this.add(document);
    return Promise.resolve(true);
  }

  #made({ collection, id }: Named): Held {
    if (collection === DECK) {
      const deck = new LiveReading(readDeck);
      this.#decks.set(id, deck);
      return deck;
    }
    const slide = new LiveReading(readSlide);
    this.#slides.set(id, slide);
    return slide;
  }
}
