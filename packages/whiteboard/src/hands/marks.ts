import { type GripHandle, Overlay } from "@agentpages/parts";
import type { Canvas } from "../canvas/canvas.js";
import type { BoardMarking } from "../session/session.js";
import { type EndPulled, LineEnds } from "./line-ends.js";

interface MarksPorts {
  canvas: Canvas;
  gripped: (handle: GripHandle, event: PointerEvent) => void;
  pulled: EndPulled;
}

/** What is shown over a board of what a person selects and does. It stays where the board goes. */
export class BoardMarks {
  readonly #canvas: Canvas;
  readonly #overlay = new Overlay();
  readonly #ends: LineEnds;
  #marks: BoardMarking | undefined;

  constructor({ canvas, gripped, pulled }: MarksPorts) {
    this.#canvas = canvas;
    this.#ends = new LineEnds(pulled);
    this.#overlay.onHandle(gripped);
    this.#overlay.element.append(...this.#ends.elements);
    canvas.element.append(this.#overlay.element);
  }

  show(marks: BoardMarking | undefined = this.#marks): void {
    this.#marks = marks;
    const { x, y, scale } = this.#canvas.camera;
    if (marks === undefined) return;
    this.#overlay.show(marks, { scale, origin: { x: -x * scale, y: -y * scale } });
    this.#ends.show(marks.ends, (point) => ({ x: (point.x - x) * scale, y: (point.y - y) * scale }));
  }
}
