import type { LiveHandle } from "@agentpages/client";
import { fromBase64 } from "@agentpages/protocol";
import * as Y from "yjs";

/** The origin of every change that came from the Store. */
const STORE = Symbol("store");

/** How a live document reads, and who is told what a person changes in it here. */
export interface ReadingPorts<T> {
  read: (yjs: Y.Doc) => T;
  written: (update: Uint8Array) => void;
}

/** A live document that a view has a copy of, and what it says. */
export class LiveReading<T extends object> {
  readonly yjs: Y.Doc = new Y.Doc();
  /** Whether the document was read, or begun here. What changes before that waits in the copy. */
  isRead = false;
  readonly #read: ReadingPorts<T>["read"];
  #says: T | undefined;

  constructor({ read, written }: ReadingPorts<T>) {
    this.#read = read;
    this.yjs.on("update", (update: Uint8Array, origin: unknown) => {
      this.#says = undefined;
      if (origin !== STORE) written(update);
    });
  }

  /** The same object until the document changes. */
  get says(): T {
    this.#says ??= this.#read(this.yjs);
    return this.#says;
  }

  /** Reads the document as a revision left it or as it is now, beside what is here already. Resolves with whether it could. */
  async open(live: LiveHandle, revision?: number): Promise<boolean> {
    const got = await live.at(revision);
    const state = got.ok ? got.value : null;
    if (state === null) return false;
    this.take(state);
    return true;
  }

  /** Takes all that the document holds. */
  take(state: Uint8Array): void {
    Y.applyUpdate(this.yjs, state, STORE);
    this.isRead = true;
  }

  merge(update: string): void {
    Y.applyUpdate(this.yjs, fromBase64(update), STORE);
  }
}
