import { DECK, type DeckWrite, type HeldDeck, type LiveDocument, MAIN, SLIDES } from "@agentpages/protocol";
import { chance, freeId, heldIn, type LiveThings, type ThingOp } from "@agentpages/things";
import * as Y from "yjs";
import { type DeckReading, readDeck } from "../deck/deck.js";
import { ELEMENTS } from "../slide/slide.js";
import { idsEver } from "./ids.js";
import { listedIn, openSlide, type OpenSlide, type Snapshot } from "./snapshot.js";
import { type HeldWords, storedIn, type StoredWords, WORDS, wordsToStore } from "./words.js";
import { worked } from "./refused.js";

/** What edits the documents of a deck. */
export interface DeckDocuments {
  deck: LiveThings;
  slide: LiveThings;
}

const entriesOf = (yjs: Y.Doc, root: string): Map<string, unknown> => new Map(yjs.getMap(root).entries());

const yjsOf = ({ parts }: LiveDocument): Y.Doc => heldIn(parts);

/** A deck that ops change, one after the other, with what that writes to each of its documents. */
export class Draft {
  /** Ids that nothing new may have. */
  readonly taken: Set<string>;
  readonly files: ReadonlySet<string>;
  readonly notices: Set<string> = new Set();
  readonly #documents: DeckDocuments;
  readonly #deck: Y.Doc;
  readonly #slides: Map<string, Y.Doc>;
  readonly #open = new Map<string, OpenSlide>();
  readonly #random: () => number;
  readonly #made = new Map<string, ThingOp[]>();
  readonly #words: Map<string, StoredWords>;
  readonly #written = new Map<string, StoredWords>();
  #reading: DeckReading;

  constructor(documents: DeckDocuments, held: HeldDeck) {
    this.#documents = documents;
    this.files = held.files;
    this.#deck = yjsOf(held.deck);
    this.#slides = new Map([...held.slides].map(([id, document]) => [id, yjsOf(document)]));
    this.#reading = readDeck(this.#deck);
    this.#random = chance(this.#deck, held.deck);
    this.#words = storedIn(held.words);
    this.taken = idsEver({ deck: this.#deck, slides: this.#slides });
    for (const { id } of listedIn(this.#reading)) this.#open.set(id, this.#read(id));
  }

  /** The deck as the ops so far leave it. */
  get now(): Snapshot {
    return { deck: this.#reading, slides: new Map(listedIn(this.#reading).map(({ id }) => [id, this.slide(id)])) };
  }

  /** An id that nothing has or had. */
  newId = (): string => {
    const id = freeId(this.taken, this.#random);
    this.taken.add(id);
    return id;
  };

  /** A slide as the ops so far leave it. One that nobody wrote yet is blank. */
  slide(id: string): OpenSlide {
    return this.#open.get(id) ?? this.#read(id);
  }

  /** Whether an element with this id is or was on a slide. */
  hasHad(slide: string, id: string): boolean {
    return entriesOf(this.#yjsOf(slide), ELEMENTS).has(`${id}/kind`);
  }

  /** Changes what the slides share. */
  share(ops: ThingOp[]): void {
    worked(this.#documents.deck.edit(this.#deck, { ops, random: this.#random }));
    this.#note(DECK, ops);
    this.#reading = readDeck(this.#deck);
  }

  /** Changes a slide, and what its elements hold when `words` says so. */
  change(id: string, { ops = [], words }: { ops?: ThingOp[]; words?: HeldWords }): void {
    worked(this.#documents.slide.edit(this.#yjsOf(id), { ops, random: this.#random }));
    this.#note(`${SLIDES}/${id}`, ops);
    if (words !== undefined) this.#store(wordsToStore(this.#words, { id, words }));
    this.#open.set(id, this.#read(id));
  }

  /** What the Store writes, at most once to each document. */
  get writes(): DeckWrite[] {
    const edits = [...this.#made].map(([key, edit]): DeckWrite => {
      const [collection = "", id = MAIN] = key.split("/");
      return { op: "edit", collection, id, edit };
    });
    return [...edits, ...[...this.#written].map(([id, words]): DeckWrite => ({ op: "put", collection: WORDS, id, data: { ...words } }))];
  }

  #read(id: string): OpenSlide {
    return openSlide(this.#yjsOf(id), { id, stored: this.#words });
  }

  #store(words: readonly [string, StoredWords][]): void {
    for (const [id, one] of words) {
      this.#words.set(id, one);
      this.#written.set(id, one);
    }
  }

  #note(key: string, ops: readonly ThingOp[]): void {
    if (ops.length > 0) this.#made.set(key, [...(this.#made.get(key) ?? []), ...ops]);
  }

  #yjsOf(id: string): Y.Doc {
    const yjs = this.#slides.get(id) ?? new Y.Doc();
    this.#slides.set(id, yjs);
    return yjs;
  }
}
