import { make, type Point } from "@agentpages/parts";

/** Which end of a line. */
type EndName = "from" | "to";

/** Called for a press on an end, with where the other one is on the board. */
export type EndPulled = (end: EndName, pulled: { event: PointerEvent; other: Point }) => void;

const ENDS = ["from", "to"] as const;

/** A handle on each end of a line. */
export class LineEnds {
  readonly elements: readonly HTMLElement[];
  #ends: readonly Point[] = [];

  constructor(pulled: EndPulled) {
    this.elements = ENDS.map((name, at) => {
      const handle = make("div", { attributes: { class: "handle end", "data-end": name, hidden: "" } });
      handle.addEventListener("pointerdown", (event) => {
        const other = this.#ends[1 - at];
        if (other !== undefined) pulled(name, { event, other });
      });
      return handle;
    });
  }

  /** Shows the handles at the ends of a line, or none without ends. `seenAt` says where a point of the board is in the view. */
  show(ends: readonly Point[], seenAt: (point: Point) => Point): void {
    this.#ends = ends;
    for (const [at, element] of this.elements.entries()) {
      const end = ends[at];
      element.hidden = end === undefined;
      if (end === undefined) continue;
      const { x, y } = seenAt(end);
      element.style.transform = `translate(${String(x)}px, ${String(y)}px)`;
    }
  }
}
