import type { State } from "@agentpages/client";
import { type Change, type Document, fromBase64 } from "@agentpages/protocol";
import * as Y from "yjs";
import { type Contents, contentsIn, NO_WORDS, WORDS } from "../words/words.js";

type Named = Pick<Document, "collection" | "id" | "revision">;

const keyOf = ({ collection, id }: Pick<Named, "collection" | "id">): string => `${collection}/${id}`;

/** A live document as far as it was read, and what it said when it was last asked. */
interface LiveCopy {
  yjs: Y.Doc;
  isRead: boolean;
  reading: unknown;
}

/** What a view has of the documents of a deck. */
export class Copy {
  readonly #state: State;
  readonly #live = new Map<string, LiveCopy>();
  readonly #words = new Map<string, Contents>();

  constructor(state: State) {
    this.#state = state;
  }

  /** Whether every live document was read. */
  get isRead(): boolean {
    return [...this.#live.values()].every(({ isRead }) => isRead);
  }

  /** Takes a document as it is. Resolves with whether it could be read. */
  async add(document: Document): Promise<boolean> {
    if (document.collection !== WORDS) return this.#read(document);
    this.#words.set(document.id, contentsIn(document.data));
    return true;
  }

  /** Takes a change of a document. Resolves with whether the document could be read, if this is the first of it. */
  async change(change: Change): Promise<boolean> {
    const { document, id, update } = change;
    const held = this.#live.get(keyOf(change));
    if (held !== undefined && update !== undefined) {
      Y.applyUpdate(held.yjs, fromBase64(update));
      held.reading = undefined;
    }
    if (document === null) this.#words.delete(change.collection === WORDS ? id : "");
    return held !== undefined || document === null || this.add(document);
  }

  /** What a live document says, read by `read` once for each change of it. */
  reading<T extends object>(named: Pick<Named, "collection" | "id">, read: (yjs: Y.Doc) => T): T {
    const held = this.#live.get(keyOf(named));
    throw new Error("unwritten");
  }

  words(id: string): Contents {
    return this.#words.get(id) ?? NO_WORDS;
  }

  async #read(named: Named): Promise<boolean> {
    const one: LiveCopy = { yjs: new Y.Doc(), isRead: false, reading: undefined };
    this.#live.set(keyOf(named), one);
    const got = await this.#state.live(named).at(named.revision);
    if (!got.ok || got.value === null) return false;
    Y.applyUpdate(one.yjs, got.value);
    one.isRead = true;
    return true;
  }
}
