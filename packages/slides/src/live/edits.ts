import type { State } from "@agentpages/client";
import { createDeckDocument, createSlideDocument, isData, type LiveThings, type StoredWords, type ThingOp, type Undo, undoDeck, undoSlide, writeWords } from "@agentpages/deck";
import { refusalOf, type StepFault } from "@agentpages/parts";
import { DATA, DECK, MAIN, type Op, SLIDES, toBase64, WORDS } from "@agentpages/protocol";
import * as Y from "yjs";
import { Copy, type DeckPart } from "./copy.js";
import { DeckHistory, type StepPlace } from "./history.js";

/** One step of a person, done whole or not at all, with the ops that an agent has too. */
export interface DeckStep {
  /** What is done to the slides as the deck has them. */
  deck?: readonly ThingOp[];
  /** What is done to what is on slides. */
  slides?: ReadonlyMap<string, readonly ThingOp[]>;
  /** What the elements and the slides hold that the step makes, by their ids. */
  words?: ReadonlyMap<string, StoredWords>;
  /** What an undo goes back to. */
  place: StepPlace;
}

export interface EditsPorts {
  state: State;
  random: () => number;
  /** Called when the Store takes a step back, and all that was done after it. */
  refused: (fault: StepFault) => void;
}

/** The documents as the Store has them. It alone knows how much they may hold, and refuses more. */
const DOCUMENTS: Readonly<Record<typeof DECK | typeof SLIDES, Pick<LiveThings, "edit"> & { undo: (yjs: Y.Doc) => Undo }>> = {
  [DECK]: { edit: createDeckDocument({ maxSlides: Infinity, maxStyles: Infinity }).edit, undo: undoDeck },
  [SLIDES]: { edit: createSlideDocument({ maxElements: Infinity }).edit, undo: undoSlide },
};

type EditedPart = { collection: keyof typeof DOCUMENTS; id: string };

interface Written {
  part: DeckPart;
  updates: Uint8Array[];
}

/** A copy of a deck that a person changes. Each step is saved as one commit. */
export class Edits {
  readonly copy: Copy;
  readonly history: DeckHistory = new DeckHistory();
  readonly #ports: EditsPorts;
  #written = new Map<string, Written>();

  constructor(ports: EditsPorts) {
    this.#ports = ports;
    this.copy = new Copy({
      state: ports.state,
      written: (part, update) => {
        const key = `${part.collection}/${part.id}`;
        const { updates } = this.#written.get(key) ?? { updates: [] };
        this.#written.set(key, { part, updates: [...updates, update] });
      },
    });
  }

  do({ deck = [], slides = new Map(), words = new Map(), place }: DeckStep): void {
    const parts: [EditedPart, readonly ThingOp[]][] = [[{ collection: DECK, id: MAIN }, deck], ...[...slides].map(([id, ops]): [EditedPart, readonly ThingOp[]] => [{ collection: SLIDES, id }, ops])];
    for (const [part, ops] of parts) if (ops.length > 0) this.#edit(part, ops);
    this.history.add(place);
    this.#save([...words].flatMap(([id, held]) => this.#hold(id, held)));
  }

  /** Takes back or does again the last step. Returns where it was, or undefined when there is none. */
  turn(way: "undo" | "redo"): StepPlace | undefined {
    const place = this.history[way]();
    this.#save([]);
    return place;
  }

  #edit(part: EditedPart, ops: readonly ThingOp[]): void {
    const [yjs, { edit, undo }] = [this.copy.yjs(part), DOCUMENTS[part.collection]];
    this.history.follow(yjs, undo);
    const verdict = edit(yjs, { ops, random: this.#ports.random });
    if (!verdict.ok) throw new Error(verdict.refusal.message);
  }

  /** Writes what an element that the step makes holds, or the notes of a slide. Returns the op of what is no live document. */
  #hold(id: string, held: StoredWords): Op[] {
    if (!isData(held)) {
      writeWords(this.copy.yjs({ collection: WORDS, id }), { form: held, random: this.#ports.random });
      return [];
    }
    this.copy.hold(id, { ...held });
    return [{ op: "put", collection: DATA, id, data: { ...held } }];
  }

  #save(puts: readonly Op[]): void {
    const merges = [...this.#written.values()].map(({ part: { collection, id }, updates }): Op => ({ op: "merge", collection, id, update: toBase64(Y.mergeUpdates(updates)) }));
    this.#written = new Map();
    const ops = [...merges, ...puts];
    if (ops.length > 0) void this.#send(ops);
  }

  async #send(ops: Op[]): Promise<void> {
    const refusal = refusalOf(await this.#ports.state.commit({ scope: "page", ops }));
    if (refusal !== undefined) this.#ports.refused(refusal);
  }
}
