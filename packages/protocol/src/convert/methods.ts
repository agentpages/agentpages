import type { FileInfo } from "../files/types.js";

export interface PagesExportParams {
  opId: string;
  /** The page file to save the export as. */
  fileId: string;
  name: string;
  /** A key of the `exports` of the page's type. */
  format: string;
  /** For a document, the tab to export. Without it, `MAIN`. */
  tab?: string;
}

export interface PagesExportResult {
  file: FileInfo;
  /** What the file could not carry, each in words for a person or an agent. */
  losses: string[];
}

export interface DocImportParams {
  opId: string;
  /** The page file to make the tab of. */
  fileId: string;
  /** The id of the new tab, which you choose. */
  id: string;
  /** The name of the new tab. Without it, the name of the file without its extension. */
  name?: string;
}

export interface DocImportResult {
  seq: number;
  /** The revision of the new tab's text. */
  revision: number;
  /** What the tab could not carry of the file. */
  notices: string[];
}

/** Files that a model of a live collection turns documents into and back, in the Store. */
export interface ConvertMethods {
  "agentpages/pages/export": { params: PagesExportParams; result: PagesExportResult };
  "agentpages/doc/import": { params: DocImportParams; result: DocImportResult };
}
