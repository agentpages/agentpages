import { type Board, type BoardChange, editBoard, ELEMENTS, followBoard, readBoard, type ThingOp, undoBoard } from "@agentpages/board";
import * as Y from "yjs";

/** The origin of every change that came from the Store. */
const STORE = Symbol("store");

interface CopyPorts {
  /** The board as it was read. Null when nobody wrote it yet. */
  state: Uint8Array | null;
  random: () => number;
  show: (change: BoardChange) => void;
}

/** A copy of a board that a person changes, and what they did to it. Nothing that others do is taken back. */
export class BoardCopy {
  readonly #yjs = new Y.Doc();
  readonly #random: () => number;
  readonly #undo = undoBoard(this.#yjs);
  /** What each step was done to, by the number of that. */
  readonly #places = new Map<number, readonly string[]>();
  #written: Uint8Array[] = [];
  #board: Board;

  constructor({ state, random, show }: CopyPorts) {
    this.#random = random;
    if (state !== null) this.merge(state);
    this.#board = readBoard(this.#yjs);
    this.#yjs.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin !== STORE) this.#written.push(update);
    });
    followBoard(this.#yjs, (change) => {
      this.#board = change.board;
      show(change);
    });
  }

  get canUndo(): boolean {
    return this.#undo.undoes !== undefined;
  }

  get canRedo(): boolean {
    return this.#undo.redoes !== undefined;
  }

  merge(update: Uint8Array): void {
    Y.applyUpdate(this.#yjs, update, STORE);
  }

  /** The ids of all that is or was on the board. */
  get taken(): ReadonlySet<string> {
    return new Set(Array.from(this.#yjs.getMap(ELEMENTS).keys(), (key) => key.slice(0, key.indexOf("/"))));
  }

  /** Does one step, whole or not at all. Returns the ids of what it made, without what that holds. */
  do(ops: readonly ThingOp[], ids: readonly string[]): readonly string[] {
    const before = this.#board;
    editBoard(this.#yjs, { ops, random: this.#random });
    const made = madeBetween(before, this.#board);
    if (this.#undo.undoes !== undefined) this.#places.set(this.#undo.undoes, made.length === 0 ? ids : made);
    return made;
  }

  /** Takes back or does again the last step. Returns what that was done to. */
  turn(way: "undo" | "redo"): readonly string[] {
    const step = way === "undo" ? this.#undo.undoes : this.#undo.redoes;
    this.#undo[way]();
    return [...this.#places].find(([at]) => at === step)?.[1] ?? Array.of();
  }

  /** Takes back the last step for good. */
  unmake(): void {
    this.#undo.undo();
    this.#undo.forgetUndone();
  }

  /** What was written since it was last asked, as one update. Undefined when that is nothing. */
  takeWritten(): Uint8Array | undefined {
    const written = this.#written;
    this.#written = [];
    return written.length === 0 ? undefined : Y.mergeUpdates(written);
  }
}

const madeBetween = (before: Board, now: Board): string[] => {
  const isNew = (id: string | null): boolean => id !== null && !before.elements.has(id);
  return [...now.elements.keys()].filter((id) => isNew(id) && !isNew(now.parentOf(id)));
};
