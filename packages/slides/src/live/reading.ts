import type { LiveHandle } from "@agentpages/client";
import { fromBase64 } from "@agentpages/protocol";
import * as Y from "yjs";

/** A live document that a view has a copy of, and what it says. */
export class LiveReading<T extends object> {
  /** Whether the document was read. What changes meanwhile waits in the copy. */
  isRead = false;
  readonly #yjs = new Y.Doc();
  readonly #read: (yjs: Y.Doc) => T;
  #says: T | undefined;

  constructor(read: (yjs: Y.Doc) => T) {
    this.#read = read;
  }

  /** The same object until the document changes. */
  get says(): T {
    this.#says ??= this.#read(this.#yjs);
    return this.#says;
  }

  /** Reads the document as a revision left it. Resolves with whether it could. */
  async open(live: LiveHandle, revision: number): Promise<boolean> {
    const got = await live.at(revision);
    const state = got.ok ? got.value : null;
    if (state === null) return false;
    Y.applyUpdate(this.#yjs, state);
    this.isRead = true;
    return true;
  }

  merge(update: string): void {
    Y.applyUpdate(this.#yjs, fromBase64(update));
    this.#says = undefined;
  }
}
