import type { Undo } from "@agentpages/deck";
import type * as Y from "yjs";

/** Where a step was done: on which slide, and to what on it. */
export interface StepPlace {
  slide: string | undefined;
  elements: readonly string[];
}

/** What a person did in one document. */
interface Done {
  undo: Undo;
  /** The step of the deck that each step of the document is part of, by the number of that. */
  steps: Map<number, number>;
}

const stepOf = ({ undo: { undoes, redoes }, steps }: Done, way: "undo" | "redo"): number | undefined => {
  const next = way === "undo" ? undoes : redoes;
  return next === undefined ? undefined : steps.get(next);
};

/** What a person did in this view, over all documents of a deck, in order. Nothing that others do is in it. */
export class DeckHistory {
  readonly #documents = new Map<Y.Doc, Done>();
  readonly #places: StepPlace[] = [];
  /** The steps that can be done again: those that were taken back since the last one. */
  #undone: number[] = [];

  /** Follows what is done in a document from now on. */
  follow(yjs: Y.Doc, undo: (yjs: Y.Doc) => Undo): void {
    if (!this.#documents.has(yjs)) this.#documents.set(yjs, { undo: undo(yjs), steps: new Map() });
  }

  /** Takes what was done since the last step as one. What was undone cannot be redone after it. */
  add(place: StepPlace): void {
    const step = this.#places.push(place) - 1;
    this.#undone = [];
    for (const { undo: { undoes }, steps } of this.#documents.values()) if (undoes !== undefined && !steps.has(undoes)) steps.set(undoes, step);
  }

  /** Takes back the last step of which anything is left. Returns where that was, or undefined when there is none. */
  undo(): StepPlace | undefined {
    const step = this.#last;
    if (step === undefined) return undefined;
    this.#undone.push(step);
    return this.#turn("undo", step);
  }

  /** Does the step again that was taken back last. */
  redo(): StepPlace | undefined {
    const step = this.#next;
    if (step === undefined) return undefined;
    this.#undone = this.#undone.filter((one) => one > step);
    return this.#turn("redo", step);
  }

  get canUndo(): boolean {
    return this.#last !== undefined;
  }

  get canRedo(): boolean {
    return this.#next !== undefined;
  }

  get #last(): number | undefined {
    return this.#steps("undo").toSorted((one, other) => other - one)[0];
  }

  get #next(): number | undefined {
    return this.#steps("redo").filter((step) => this.#undone.includes(step)).toSorted((one, other) => one - other)[0];
  }

  /** The step that comes next in each document. */
  #steps(way: "undo" | "redo"): number[] {
    return [...this.#documents.values()].flatMap((done) => stepOf(done, way) ?? []);
  }

  #turn(way: "undo" | "redo", step: number): StepPlace | undefined {
    for (const done of this.#documents.values()) if (stepOf(done, way) === step) done.undo[way]();
    return this.#places[step];
  }
}
