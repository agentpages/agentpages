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
  steps: Map<number | undefined, number>;
}

/** What an `Undo` calls the step that comes next. */
const NEXT = { undo: "undoes", redo: "redoes" } as const;

type Way = keyof typeof NEXT;

const stepOf = ({ undo, steps }: Done, way: Way): number | undefined => steps.get(undo[NEXT[way]]);

/** What a person did in this view, over all documents of a deck, in order. Nothing that others do is in it. */
export class DeckHistory {
  readonly #documents = new Map<Y.Doc, Done>();
  readonly #places = new Map<number, StepPlace>();

  /** Follows what is done in a document from now on. */
  follow(yjs: Y.Doc, undo: (yjs: Y.Doc) => Undo): void {
    if (!this.#documents.has(yjs)) this.#documents.set(yjs, { undo: undo(yjs), steps: new Map() });
  }

  /** Takes what was done since the last step as one. What was undone cannot be redone after it. */
  add(place: StepPlace): void {
    const step = this.#places.size;
    this.#places.set(step, place);
    for (const { undo, steps } of this.#documents.values()) {
      undo.forgetUndone();
      if (undo.undoes !== undefined && !steps.has(undo.undoes)) steps.set(undo.undoes, step);
    }
  }

  /** Takes back the last step of which anything is left. Returns where that was, or undefined when there is none. */
  undo(): StepPlace | undefined {
    return this.#turn("undo", Math.max(...this.#steps("undo")));
  }

  /** Does the step again that was taken back last. */
  redo(): StepPlace | undefined {
    return this.#turn("redo", Math.min(...this.#steps("redo")));
  }

  get canUndo(): boolean {
    return this.#steps("undo").length > 0;
  }

  get canRedo(): boolean {
    return this.#steps("redo").length > 0;
  }

  /** The step that comes next in each document that has one. */
  #steps(way: Way): number[] {
    return [...this.#documents.values()].flatMap((done) => stepOf(done, way) ?? []);
  }

  #turn(way: Way, step: number): StepPlace | undefined {
    for (const done of this.#documents.values()) if (stepOf(done, way) === step) done.undo[way]();
    return this.#places.get(step);
  }
}
