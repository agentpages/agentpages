import type { Empty } from "../common/types.js";

export interface ViewRevealParams {
  collection: string;
  id: string;
}

export interface ViewMethods {
  "agentpages/view/reveal": { params: ViewRevealParams; result: Empty };
}
