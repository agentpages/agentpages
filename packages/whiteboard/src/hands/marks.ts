import { type GripHandle, Overlay, type OverlayMarks } from "@agentpages/parts";
import type { Canvas } from "../canvas/canvas.js";

/** What is shown over a board of what a person selects and does. It stays where the board goes. */
export class BoardMarks {
  readonly #canvas: Canvas;
  readonly #overlay = new Overlay();
  #marks: OverlayMarks | undefined;

  constructor(canvas: Canvas, gripped: (handle: GripHandle, event: PointerEvent) => void) {
    this.#canvas = canvas;
    this.#overlay.onHandle(gripped);
    canvas.element.append(this.#overlay.element);
  }

  show(marks: OverlayMarks | undefined = this.#marks): void {
    this.#marks = marks;
    const { x, y, scale } = this.#canvas.camera;
    if (marks !== undefined) this.#overlay.show(marks, { scale, origin: { x: -x * scale, y: -y * scale } });
  }
}
