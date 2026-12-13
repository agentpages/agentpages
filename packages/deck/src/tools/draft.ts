import { DECK, type DeckWrite, type HeldDeck, type LiveDocument, MAIN, SLIDES } from "@agentpages/protocol";
import { chance, freeId, heldIn, type LiveThings, type ThingOp, thingsIn } from "@agentpages/things";
import * as Y from "yjs";
import { type DeckReading, readDeck } from "../deck/deck.js";
import { OUTLINE } from "../deck/outline.js";
import { ELEMENTS } from "../slide/slide.js";
import { listedIn, openSlide, type OpenSlide, type Snapshot } from "./snapshot.js";
import { type HeldWords, storedWords, wordsIn, NO_WORDS, WORDS } from "./words.js";
import { worked } from "./refused.js";
import { Trail } from "./wording/trail.js";

/** What edits the documents of a deck. */
export interface DeckDocuments {
  deck: LiveThings;
  slide: LiveThings;
}

const entriesOf = (yjs: Y.Doc, root: string): Map<string, unknown> => new Map(yjs.getMap(root).entries());

/** The ids that things of a root have or had. */
const idsEver = (yjs: Y.Doc, root: string): string[] => [...thingsIn(entriesOf(yjs, root)).keys()];

const yjsOf = ({ parts }: LiveDocument): Y.Doc => heldIn(parts);

/** A deck that ops change, one after the other, with what that writes to each of its documents. */
export class Draft {
  /** Ids that nothing new may have. */
  readonly taken: Set<string>;
  readonly files: ReadonlySet<string>;
  readonly notices: Set<string> = new Set();
  readonly trail: Trail = new Trail();
  readonly #documents: DeckDocuments;
  readonly #deck: Y.Doc;
  readonly #slides: Map<string, Y.Doc>;
  readonly #open = new Map<string, OpenSlide>();
  readonly #random: () => number;
  readonly #made = new Map<string, ThingOp[]>();
  readonly #written = new Map<string, HeldWords>();
  #reading: DeckReading;

  constructor(documents: DeckDocuments, held: HeldDeck) {
    this.#documents = documents;
    this.files = held.files;
    this.#deck = yjsOf(held.deck);
    this.#slides = new Map([...held.slides].map(([id, document]) => [id, yjsOf(document)]));
    this.#reading = readDeck(this.#deck);
    this.#random = chance(this.#deck, held.deck);
    this.taken = new Set([...idsEver(this.#deck, OUTLINE), ...idsEver(this.#deck, "styles"), ...this.#slides.keys(), ...[...this.#slides.values()].flatMap((yjs) => idsEver(yjs, ELEMENTS))]);
    for (const { id } of listedIn(this.#reading)) this.#open.set(id, openSlide(this.#yjsOf(id), wordsIn(held.words.get(id))));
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
    return this.#open.get(id) ?? openSlide(this.#yjsOf(id), NO_WORDS);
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
    const yjs = this.#yjsOf(id);
    worked(this.#documents.slide.edit(yjs, { ops, random: this.#random }));
    this.#note(`${SLIDES}/${id}`, ops);
    if (words !== undefined) this.#written.set(id, words);
    this.#open.set(id, openSlide(yjs, words ?? this.slide(id).words));
  }

  /** What the Store writes, at most once to each document. */
  get writes(): DeckWrite[] {
    const edits = [...this.#made].map(([key, edit]): DeckWrite => {
      const [collection = "", id = MAIN] = key.split("/");
      return { op: "edit", collection, id, edit };
    });
    return [...edits, ...[...this.#written].map(([id, words]): DeckWrite => ({ op: "put", collection: WORDS, id, data: storedWords(words) }))];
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
