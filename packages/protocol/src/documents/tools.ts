import type { DocOp, DocView } from "./types.js";

/** The model of the text of a document. */
export const PROSE = "prose";

/** The collection that makes a page of a type a document, live under the model `PROSE`. */
export const BODY = "body";

/** The document of `BODY` that is the text of the page. */
export const MAIN = "main";

export interface DocEditParams {
  opId: string;
  pageId: string;
  ops: DocOp[];
}

/** A `doc_edit` as it arrives. */
export interface DocEditRequest extends Omit<DocEditParams, "ops"> {
  ops: unknown[];
}

export interface DocEditResult {
  /** The commit the edit is, in the log of the page. */
  seq: number;
  /** The revision of the document now. */
  revision: number;
  /** A line for each block that is new, changed or gone. */
  text: string;
  notices: string[];
}

export interface DocReadParams {
  pageId: string;
  view: DocView;
}

export interface DocReadResult {
  /** The revision that was read: 0 for a document that never was. */
  revision: number;
  text: string;
}

export interface DocTools {
  doc_edit: { params: DocEditParams; result: DocEditResult };
  doc_read: { params: DocReadParams; result: DocReadResult };
}
