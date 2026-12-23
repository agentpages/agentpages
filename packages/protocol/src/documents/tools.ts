import type { DocOp, DocView } from "./types.js";

/** The model of the text of a document. */
export const PROSE = "prose";

/** The collection that makes a page of a type a document, live under the model `PROSE`. */
export const BODY = "body";

/** The document of `BODY` that is the first tab of the page, which is always there. */
export const MAIN = "main";

/** What `MAIN` is called while no document of `TABS` names it. */
export const MAIN_NAME = "Tab 1";

/** The collection of the tabs of a document beside `MAIN`, each the name of a document of `BODY`. */
export const TABS = "tabs";

/** The collection of the lists of choices of a document's dropdowns. */
export const ENUMS = "enums";

/** The collection of the people who opened a document, by the ids of their `Actor`. */
export const PEOPLE = "people";

/** The formats of the files the model `PROSE` makes of a tab. */
export const DOC_FORMATS = ["md", "docx"] as const;

/** Each of `DOC_FORMATS` as the `exports` of a type declare it. */
export const DOC_EXPORTS: Record<(typeof DOC_FORMATS)[number], { title: string; mimeType: string; extension: string }> = {
  md: { title: "Markdown", mimeType: "text/markdown", extension: "md" },
  docx: { title: "Word", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx" },
};

/** The format of the files the model `PROSE` makes tabs of. */
export const DOC_IMPORT = "docx";

export interface DocEditParams {
  opId: string;
  pageId: string;
  /** The tab to edit. Without it, `MAIN`. */
  tab?: string;
  ops: DocOp[];
  suggest?: boolean;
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
  /** The tab to read. Without it, `MAIN`. */
  tab?: string;
  /** The revision to read. Without it, the tab as it is. */
  revision?: number;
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
