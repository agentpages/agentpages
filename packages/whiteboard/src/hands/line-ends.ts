import { make, type Point } from "@agentpages/parts";

/** Which end of a line. */
type EndName = "from" | "to";

/** Called for a press on an end, with where the other one is on the board. */
export type EndPulled = (end: EndName, pulled: { event: PointerEvent; other: Point }) => void;

const PAIRS: readonly (readonly [name: EndName, other: EndName])[] = [["from", "to"], ["to", "from"]];

/** A handle on each end of a line. */
export class LineEnds {
  readonly elements: readonly HTMLElement[];
  readonly #handles: readonly { other: EndName; element: HTMLElement }[];
  readonly #other = new Map<EndName, Point>();

  constructor(pulled: EndPulled) {
    this.#handles = PAIRS.map(([name, other]) => {
      const element = make("div", { attributes: { class: "handle end", "data-end": name } });
      element.addEventListener("pointerdown", (event) => {
        const point = this.#other.get(name);
        if (point !== undefined) pulled(name, { event, other: point });
      });
      return { other, element };
    });
    this.elements = this.#handles.map(({ element }) => element);
  }

  /** Shows the handles at the ends of a line, or none without ends. `seenAt` says where a point of the board is in the view. */
  show(ends: readonly Point[], seenAt: (point: Point) => Point): void {
    this.#other.clear();
    for (const [at, { other, element }] of this.#handles.entries()) {
      const end = ends[at];
      element.hidden = end === undefined;
      if (end === undefined) continue;
      this.#other.set(other, end);
      const { x, y } = seenAt(end);
      element.style.transform = `translate(${String(x)}px, ${String(y)}px)`;
    }
  }
}
