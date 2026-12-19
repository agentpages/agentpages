import type { Bounds } from "./values.ts";
import { numberIn } from "./spec.ts";

const MAX_PARTS = numberIn(/such as slides, at most (\d+)\. The view/u);

/** Sections 4.5, 5.4 and 5.5: a thread has at least one entry, a reaction someone, a render at most so many diagnostics. */
export const LIST_BOUNDS: Record<string, Bounds> = {
  entries: { min: 1, max: Infinity },
  by: { min: 1, max: Infinity },
  diagnostics: { min: 0, max: numberIn(/At most (\d+) diagnostics are returned/u) },
  findings: { min: 0, max: numberIn(/A `PartReport` has at most (\d+) of them/u) },
  "LayoutFinding.elements": { min: 1, max: 2 },
  parts: { min: 0, max: MAX_PARTS },
  reports: { min: 0, max: MAX_PARTS },
  sheets: { min: 0, max: numberIn(/There are at most ([\d,]+) `sheets`/u) },
  "Printout.losses": { min: 0, max: numberIn(/and at most (\d+) `losses`/u) },
};
