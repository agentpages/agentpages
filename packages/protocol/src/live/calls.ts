import type { Commit } from "../state/types.js";

/** An agent's edit of one document of a live collection, in the form its model defines. */
export interface LiveEditParams {
  opId: string;
  pageId: string;
  collection: string;
  id: string;
  edit: unknown;
}

export interface LiveEditResult {
  commit: Commit;
  answer: unknown;
}

/** What an agent asks to see of one document of a live collection, in the form its model defines. */
export interface LiveReadParams {
  pageId: string;
  collection: string;
  id: string;
  /** The revision to read. Without it, the document as it is. */
  revision?: number;
  view: unknown;
}

export interface LiveReadResult {
  /** The revision that was read: 0 for a document that never was. */
  revision: number;
  answer: unknown;
}

/** What the tools that edit and read live documents are built on. Neither is a tool itself. */
export interface LiveCalls {
  edit: { params: LiveEditParams; result: LiveEditResult };
  read: { params: LiveReadParams; result: LiveReadResult };
}
