import { DATA, type DeckWrite, type HeldDeck, type LiveDocument, WORDS } from "@agentpages/protocol";
import { heldIn } from "@agentpages/things";
import type { Node } from "prosemirror-model";
import type { ElementData } from "../html/content.js";
import { asWords, readWords } from "./document.js";
import { dataIn, isData, type StoredWords } from "./forms.js";
import { type HeldIn, type HeldWords, wordsToStore } from "./held.js";

const readingOf = ({ parts }: LiveDocument): Node => readWords(heldIn(parts));

/** What the elements of a deck hold while ops change it, and what that writes. */
export class WrittenWords implements HeldIn {
  readonly words: Map<string, Node>;
  readonly data: Map<string, ElementData>;
  readonly #written = new Map<string, StoredWords>();

  constructor({ words, data }: Pick<HeldDeck, "words" | "data">) {
    this.words = new Map([...words].map(([id, document]) => [id, readingOf(document)]));
    this.data = dataIn(data);
  }

  /** Makes a slide hold some words. */
  store(slide: string, held: HeldWords): void {
    for (const [id, one] of wordsToStore(this, { id: slide, words: held })) {
      if (isData(one)) this.data.set(id, one);
      else this.words.set(id, asWords(one));
      this.#written.set(id, one);
    }
  }

  /** What the Store writes, at most once to each document. */
  get writes(): DeckWrite[] {
    return [...this.#written].map(([id, one]): DeckWrite => (isData(one) ? { op: "put", collection: DATA, id, data: { ...one } } : { op: "edit", collection: WORDS, id, edit: one }));
  }
}
