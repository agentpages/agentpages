import type { FileInfo } from "../files/types.js";

export interface PagesExportParams {
  opId: string;
  /** The page file to save the export as. */
  fileId: string;
  name: string;
  /** A key of the `exports` of the page's type. */
  format: string;
  /** The part of the page to export. For a document, a tab, and `MAIN` without it. */
  part?: string;
  /** For a `pdf`: with what is written beside the parts. */
  notes?: true;
}

export interface PagesExportResult {
  file: FileInfo;
  /** What the file could not carry, each in words for a person or an agent. */
  losses: string[];
}

/** What to download of a page, as `PagesExportParams` has it. */
export type PagesDownloadParams = Pick<PagesExportParams, "format" | "part" | "notes">;

export interface PagesDownloadResult extends Pick<PagesExportResult, "losses"> {
  /** The bytes of the file, as base64. */
  blob: string;
  mimeType: string;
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

/** A copy of a page for whoever reads it, which the page does not keep. No tool does this: an agent exports. */
export interface DownloadMethods {
  "agentpages/pages/download": { params: PagesDownloadParams; result: PagesDownloadResult };
}
