import type { Point } from "@agentpages/parts";
import type { BeginGesture } from "../session/outcome.js";

/** What a drag does, and what a press does that is no drag. */
export interface Press {
  cursor?: string;
  begin: (from: Point) => BeginGesture;
  click: () => void;
  dropped?: (made: readonly string[]) => void;
}

export const nothing = (): void => {};
