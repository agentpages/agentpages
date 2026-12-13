import type { Empty } from "../common/types.js";
import type { PartReport } from "../findings/types.js";

export interface ViewRevealParams {
  collection: string;
  id: string;
}

export interface ViewExportParams {
  format: string;
}

export interface ViewExportResult {
  blob: string;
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

export interface ViewMethods {
  "agentpages/view/reveal": { params: ViewRevealParams; result: Empty };
  "agentpages/view/export": { params: ViewExportParams; result: ViewExportResult };
  "agentpages/view/inspect": { params: ViewInspectParams; result: Inspection };
}
