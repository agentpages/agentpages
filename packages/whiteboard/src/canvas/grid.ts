import { make } from "@agentpages/parts";

/** The least that two dots are apart, in px of the view. From twice as much on, there is room for others between them. */
const CLOSEST = 14;

/** How far apart the dots are at 100%, where none are between them. */
const APART = 28;

/** How often the dots repeat, before they are scaled. */
const PERIOD = 2 * CLOSEST;

const px = (value: number): string => `${String(value)}px`;

/** How far from the edge of the view the dots begin, when one of them lies at a place. */
const startOf = (place: number, period: number): number => {
  const from = (place - period / 4) % period;
  return from > 0 ? from - period : from;
};

/**
 * The dots that a board lies on. They are painted once and then moved and scaled with the board, as to paint all of them
 * takes a slow computer longer than a frame. Dots come and go between the others while a person zooms, so that they are
 * never too close or too far apart.
 */
export class Grid {
  readonly element: HTMLElement;
  readonly #dots = make("div", { attributes: { class: "dots" } });

  constructor() {
    this.element = make("div", { attributes: { class: "grid", "aria-hidden": "true" }, children: [this.#dots] });
  }

  /** Moves the dots to where the origin of the board is, at a scale. */
  place([left, top]: readonly [number, number], scale: number): void {
    const grown = this.#grownAt(scale);
    const { style } = this.#dots;
    this.#dots.toggleAttribute("data-moving", true);
    style.transform = `translate(${px(startOf(left, PERIOD * grown))}, ${px(startOf(top, PERIOD * grown))}) scale(${String(grown)})`;
    style.setProperty("--fresh", String(grown - 1));
  }

  /** Lets the browser paint the dots anew, as large as they always are. */
  rest(scale: number): void {
    this.#dots.style.setProperty("--px", String(1 / this.#grownAt(scale)));
    this.#dots.toggleAttribute("data-moving", false);
  }

  /** How many times as far apart the dots are as they are painted, from 1 to 2. */
  #grownAt(scale: number): number {
    const apart = (APART * scale) / CLOSEST;
    return apart / 2 ** Math.floor(Math.log2(apart));
  }
}
