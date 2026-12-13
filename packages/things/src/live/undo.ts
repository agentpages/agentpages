import type * as Y from "yjs";

/** What one viewer did to a document, step by step. */
export interface Undo {
  /** The step that `undo` takes back next, as the number of those made here before it. Undefined when there is none. */
  readonly undoes: number | undefined;
  /** The step that `redo` does again next, by the same number. */
  readonly redoes: number | undefined;
  /** Takes back the last step that has anything left to take back. False when there is none. */
  undo: () => boolean;
  /** Does again what the last undo took back. */
  redo: () => boolean;
  /** Forgets what was undone, as a new step does. */
  forgetUndone: () => void;
  /** Stops following the document. */
  stop: () => void;
}

/** What an entry held before a step. */
interface Was {
  map: Y.Map<unknown>;
  key: string;
  isThere: boolean;
  value: unknown;
}

/** One transaction, as what each entry held before it that nobody else wrote since. */
interface Step {
  number: number;
  was: Was[];
}

const wasIn = (event: Y.YMapEvent<unknown>): Was[] =>
  [...event.changes.keys].map(([key, { action, oldValue }]): Was => ({ map: event.target, key, isThere: action !== "add", value: oldValue }));

const putBack = ({ map, key, isThere, value }: Was): void => {
  if (isThere) map.set(key, value);
  else map.delete(key);
};

/** Leaves out of steps the entries that somebody else wrote, and the steps that this empties. */
const without = (steps: readonly Step[], { target, changes }: Y.YMapEvent<unknown>): Step[] =>
  steps.map(({ number, was }) => ({ number, was: was.filter(({ map, key }) => map !== target || !changes.keys.has(key)) })).filter(({ was }) => was.length > 0);

class Steps implements Undo {
  readonly #yjs: Y.Doc;
  readonly #maps: Y.Map<unknown>[];
  readonly #steps: Record<"undo" | "redo", Step[]> = { undo: [], redo: [] };
  #made: Was[] = [];
  #count = 0;

  constructor(yjs: Y.Doc, roots: readonly string[]) {
    this.#yjs = yjs;
    this.#maps = roots.map((root) => yjs.getMap(root));
    for (const map of this.#maps) map.observe(this.#follow);
    yjs.on("afterTransaction", this.#close);
  }

  get undoes(): number | undefined {
    return this.#steps.undo.at(-1)?.number;
  }

  get redoes(): number | undefined {
    return this.#steps.redo.at(-1)?.number;
  }

  undo(): boolean {
    return this.#take("undo", "redo");
  }

  redo(): boolean {
    return this.#take("redo", "undo");
  }

  forgetUndone(): void {
    this.#steps.redo = [];
  }

  stop(): void {
    for (const map of this.#maps) map.unobserve(this.#follow);
    this.#yjs.off("afterTransaction", this.#close);
  }

  readonly #follow = (event: Y.YMapEvent<unknown>, { local }: Y.Transaction): void => {
    if (local) {
      this.#made.push(...wasIn(event));
      return;
    }
    this.#steps.undo = without(this.#steps.undo, event);
    this.#steps.redo = without(this.#steps.redo, event);
  };

  readonly #close = ({ origin }: Y.Transaction): void => {
    if (origin === this || this.#made.length === 0) return;
    this.#steps.undo.push({ number: this.#count, was: this.#takeMade() });
    this.#count += 1;
    this.forgetUndone();
  };

  #takeMade(): Was[] {
    const made = this.#made;
    this.#made = [];
    return made;
  }

  #take(from: "undo" | "redo", to: "undo" | "redo"): boolean {
    const step = this.#steps[from].pop();
    if (step === undefined) return false;
    this.#yjs.transact(() => { step.was.forEach(putBack); }, this);
    this.#steps[to].push({ number: step.number, was: this.#takeMade() });
    return true;
  }
}

/**
 * Undoes what is written to the roots of a copy of a document, and not what merges into it. Each transaction is a step.
 * What somebody else wrote since stays. The undo of Yjs would leave it empty or write over it where two wrote one entry.
 */
export const undoIn = (yjs: Y.Doc, roots: readonly string[]): Undo => new Steps(yjs, roots);
