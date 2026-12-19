import type { DocNames } from "../documents/types.js";

/** A live document as the Store keeps it. */
export interface LiveDocument {
  /**
   * The same for as long as the page. A model names what it writes itself after it: the Store writes to a document under
   * its lock, so no two writes share a session.
   */
  session: string;
  /** A state, then the updates saved since, oldest first. None for a document that does not exist. */
  parts: readonly Uint8Array[];
}

/** What a change makes of a live document. */
export interface LiveChange {
  /** What takes a holder of the document as it was to the document after the change. It includes whatever the model repaired. */
  update: Uint8Array;
  /** What the model repaired, each in words for a person or an agent. Empty when it repaired nothing. */
  notices: string[];
}

/** Who writes: a viewer's id on the page, or `agent`, and what they are called. */
export interface LiveAuthor {
  id: string;
  name?: string;
}

/** What an agent asks of a model, in the form the model defines, and in whose name. */
export interface LiveAsked {
  edit: unknown;
  by: LiveAuthor;
  /** The most bytes of one update. The edit itself can be of any size, but it brings nothing that an editor could not write again in updates of at most so many. */
  maxUpdateBytes: number;
}

/** An update that a client asks a model to merge, and in whose name. */
export interface LiveBrought {
  update: Uint8Array;
  by: LiveAuthor;
}

/** Why a model refuses what it was asked. `message` says it in words an agent can act on. */
export interface LiveRefusal {
  error: "NotFound" | "Conflict" | "InvalidParams" | "LimitExceeded";
  message: string;
  /** Which rule of the model, for an agent that can act on it. */
  code?: string;
  /** What the document holds now, where that helps. */
  current?: string;
  /** Which part of the edit is to blame. Without it, all of it is. */
  opIndex?: number;
}

export type LiveVerdict<T> = { ok: true; value: T } | { ok: false; refusal: LiveRefusal };

/** What a model made of an agent's edit: what it changed, if anything, and what it tells the agent. */
export interface LiveEdited {
  change: LiveChange | null;
  answer: unknown;
  /** The files of the page that what the edit wrote shows. The Store refuses the edit when one of them is not there. */
  files?: string[];
}

/** A file that a model made of a document, and what the file could not carry, each in words for a person or an agent. */
export interface LiveFile {
  blob: Uint8Array;
  losses: string[];
}

/** An update that makes a new document of a file, as a client would send it, and what the document could not carry. */
export interface LiveImport {
  update: Uint8Array;
  losses: string[];
}

/** How a model turns documents into files and back. A format is a key of the `exports` of a type. */
export interface LiveFiles {
  /** The formats it makes files of. */
  exports: readonly string[];
  /** The formats it makes documents of. */
  imports: readonly string[];
  /** A file of a document. `asked` names one of `exports`, in a form the model defines. */
  export(document: LiveDocument, asked: unknown): Promise<LiveVerdict<LiveFile>>;
  /** A new document of a file of one of `imports`. A file that is not of that format is `InvalidParams`. */
  import(file: { format: string; blob: Uint8Array }): Promise<LiveVerdict<LiveImport>>;
}

/**
 * What the bytes of a live collection mean. A Store keeps bytes and revisions, and a model makes sense of them.
 *
 * - It keeps nothing between two calls that changes what it says, changes no bytes it is given, and says the same of
 *   the same bytes.
 * - It reads every state and every update it ever returned: a Store keeps them for as long as the page.
 * - Updates merge: in whatever order they are merged, and however often, the document is the same.
 * - A `null` change leaves the document as it is. Any other becomes a revision.
 * - It throws only on a defect of its own, such as parts it never returned. What a client sent it refuses instead.
 */
export interface LiveModel {
  /** The whole of a document that exists. */
  state(document: LiveDocument): Uint8Array;
  /**
   * The names under which an update of a client writes something that the document does not have: what it calls the
   * client that wrote it. A Store lets nobody write under a name that someone else wrote under first. None for an
   * update that cannot be read.
   */
  writers(document: LiveDocument, update: Uint8Array): readonly string[];
  /**
   * The document with an update of a client merged in, and repaired if that leaves it broken. An update that cannot
   * be read, or that builds on one the document does not hold, or that says something else under an id the document has, or that writes in the name of someone else, is `InvalidParams`:
   * the client sends it no more.
   */
  merge(document: LiveDocument, brought: LiveBrought): LiveVerdict<LiveChange | null>;
  /** The document made what `earlier`, the parts of one of its revisions, hold. What `earlier` lacks is removed again. */
  restore(document: LiveDocument, earlier: readonly Uint8Array[]): LiveChange | null;
  /** The document after an agent's edit. */
  edit(document: LiveDocument, asked: LiveAsked): LiveVerdict<LiveEdited>;
  /** What an agent asked to see of a document, which may not exist yet. The model defines the form of both. */
  read(document: LiveDocument, view: unknown): LiveVerdict<unknown>;
  /** The words that carry each comment thread, by the id of the thread. A thread whose words are all gone has none. `names` is what the document can name now. */
  anchors(document: LiveDocument, names: DocNames): Record<string, string>;
  /** How it turns documents into files and back. A model without it makes no files. */
  files?: LiveFiles;
}
