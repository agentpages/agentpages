import type { ScreenNow } from "../../view/screen.js";
import { ShownStrip, type StripEditorPorts } from "./shown-strip.js";

export type { StripEditorPorts } from "./shown-strip.js";

/** Adds, copies, skips, deletes and moves the slides of a deck in its strip, from the first time that the deck is drawn. */
export class StripEditor {
  readonly #ports: StripEditorPorts;
  #shown: ShownStrip | undefined;

  constructor(ports: StripEditorPorts) {
    this.#ports = ports;
  }

  show(now: ScreenNow): void {
    this.#shown ??= new ShownStrip(this.#ports, now);
    this.#shown.show(now);
  }
}
