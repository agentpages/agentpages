import { plus, type Point } from "../arrange/geometry/area.js";
import type { HandNow } from "../arrange/gesture/hand.js";

interface NudgePorts {
  begin: () => void;
  move: (now: HandNow) => void;
  drop: () => void;
}

/** Moves something by arrows. One that is held is one step, however far it goes. */
export class Nudge {
  readonly #ports: NudgePorts;
  #gone: Point | undefined;

  constructor(ports: NudgePorts) {
    this.#ports = ports;
  }

  push(by: Point): void {
    if (this.#gone === undefined) this.#ports.begin();
    this.#gone = plus(this.#gone ?? { x: 0, y: 0 }, by);
    this.#ports.move({ at: this.#gone, by: this.#gone, shift: false, alt: true });
  }

  /** Called when the arrow is let go, or another key is pressed. */
  let(): void {
    if (this.#gone === undefined) return;
    this.#gone = undefined;
    this.#ports.drop();
  }
}
