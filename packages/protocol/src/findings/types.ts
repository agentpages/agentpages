/** A box on a part of a page, in whole px of the part at its full size. One that begins left of the part or over it has an `x` or `y` under 0. */
export interface PartBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where an element is. */
export interface LaidOut {
  id: string;
  box: PartBox;
}

/** So many px at some edges of a part. An edge that nothing is to be said of is left out. */
export interface AtEdges {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
}

/** Something that looks wrong on a part of a page, with the elements it is about. */
export type LayoutFinding =
  | { kind: "overflow"; elements: LaidOut[]; content: { width: number; height: number } }
  | { kind: "off_canvas"; elements: LaidOut[]; past: AtEdges }
  | { kind: "near_edge"; elements: LaidOut[]; gap: AtEdges }
  | { kind: "overlap"; elements: LaidOut[]; area: number }
  | { kind: "touching"; elements: LaidOut[]; gap: number }
  | { kind: "small_text"; elements: LaidOut[]; size: number; least: number }
  | { kind: "contrast"; elements: LaidOut[]; ratio: number; least: number; color: string; behind: string }
  | { kind: "empty"; elements: LaidOut[] };

/** What was found on one part of a page. */
export interface PartReport {
  part: string;
  findings: LayoutFinding[];
  /** Whether more was found than a report holds. */
  truncated: boolean;
}
