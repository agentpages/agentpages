import type { Empty } from "../common/types.js";
import type { PartReport } from "../findings/types.js";

export interface ViewRevealParams {
  collection: string;
  id: string;
}

export interface ViewInspectParams {
  parts: string[];
}

/** What a view found on the parts it was asked for. One that is not there has no report. */
export interface Inspection {
  /** The last commit to the state of the page that the parts were drawn at. 0 when there is none. */
  seq: number;
  /** The ids of the parts there are, in order. Of many, the first 100. */
  parts: string[];
  reports: PartReport[];
}

/** What to lay a page out for. Without `part`, all that a person is shown of it. */
export type ViewPrintParams =
  | {
      as: "pdf";
      part?: string;
      /** Adds what is written beside the parts. */
      notes?: true;
    }
  | { as: "png"; part?: string };

/** A page laid out for a file: each part on a sheet, one under the other. */
export interface Printout extends Pick<Inspection, "seq" | "parts"> {
  /** The ids of the parts that are laid out, in order. */
  sheets: string[];
  /** The size of every sheet, in px. */
  sheet: { width: number; height: number };
  /** What the file does not show, each in words for a person. */
  losses: string[];
}

/** A file to make of a page, in a format of its type's `exports`. Without `part`, of all of it. */
export interface ViewExportParams {
  format: string;
  part?: string;
}

/** A file that a view made, as base64, and what it does not carry, each in words for a person. */
export interface ViewExportResult {
  blob: string;
  losses: string[];
}

export interface ViewMethods {
  "agentpages/view/reveal": { params: ViewRevealParams; result: Empty };
  "agentpages/view/inspect": { params: ViewInspectParams; result: Inspection };
  "agentpages/view/print": { params: ViewPrintParams; result: Printout };
  "agentpages/view/export": { params: ViewExportParams; result: ViewExportResult };
}
