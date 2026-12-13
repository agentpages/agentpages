import * as Y from "yjs";

/** Where a step was done: on which slide, and to what on it. */
export interface DeckPlace {
  slide: string | undefined;
  elements: readonly string[];
}

/** The key under which what Yjs takes back knows the step that it is part of. */
const STEP = Symbol("step");

interface StackItem {
  meta: Map<unknown, unknown>;
}

const stepOf = (stack: readonly StackItem[]): number => Number(stack.at(-1)?.meta.get(STEP));

/** What a person did in this view, over all documents of a deck, in order. Nothing that others do is in it. */
export class DeckHistory {
  readonly #managers = new Map<Y.Doc, Y.UndoManager>();
  readonly #places: DeckPlace[] = [];
  /** The number of the step that is being done, undone or redone. */
  #step = 0;

  /** Begins a step in some documents. What was undone cannot be redone after it. */
  begin(place: DeckPlace, documents: readonly Y.Doc[]): void {
    this.#step = this.#places.push(place) - 1;
    for (const yjs of documents) if (!this.#managers.has(yjs)) this.#managers.set(yjs, this.#managerOf(yjs));
    for (const manager of this.#managers.values()) manager.clear(false, true);
  }

  /** Takes back the last step. Returns where that was, or undefined when there is none. */
  undo(): DeckPlace | undefined {
    return this.#turn("undo", (steps) => Math.max(...steps));
  }

  /** Does the step again that was taken back last. */
  redo(): DeckPlace | undefined {
    return this.#turn("redo", (steps) => Math.min(...steps));
  }

  get canUndo(): boolean {
    return [...this.#managers.values()].some((manager) => manager.canUndo());
  }

  get canRedo(): boolean {
    return [...this.#managers.values()].some((manager) => manager.canRedo());
  }

  #turn(way: "undo" | "redo", choose: (steps: number[]) => number): DeckPlace | undefined {
    const all = [...this.#managers.values()].filter((manager) => manager[`${way}Stack`].length > 0);
    if (all.length === 0) return undefined;
    this.#step = choose(all.map((manager) => stepOf(manager[`${way}Stack`])));
    for (const manager of all) if (stepOf(manager[`${way}Stack`]) === this.#step) manager[way]();
    return this.#places[this.#step];
  }

  #managerOf(yjs: Y.Doc): Y.UndoManager {
    const manager = new Y.UndoManager(yjs, { captureTimeout: 0 });
    manager.on("stack-item-added", ({ stackItem }: { stackItem: StackItem }) => {
      stackItem.meta.set(STEP, this.#step);
    });
    return manager;
  }
}
