import type { Point } from "@agentpages/parts";
import type { Canvas } from "../canvas/canvas.js";
import { adding } from "../session/outcome.js";
import type { Session } from "../session/session.js";
import { lining } from "./line.js";
import { madeAt, making } from "./make.js";
import { nothing, type Press } from "./press.js";
import { type BoxTool, drawsLine, type LineTool } from "./tools.js";

export interface MakerPorts {
  canvas: Canvas;
  session: Session;
  newId: () => string;
  /** Called when a tool made an element that has room for words. */
  made: (ids: readonly string[]) => void;
  /** Called when a tool drew a line. */
  drawn: () => void;
}

/** What the tools put on the board. */
export class Maker {
  readonly #ports: MakerPorts;

  constructor(ports: MakerPorts) {
    this.#ports = ports;
  }

  /** Makes an element at a point, as large as it is without being told. */
  place(tool: BoxTool, at: Point): void {
    const { session, made } = this.#ports;
    made(session.run([adding([madeAt(tool, at)])]));
  }

  /** What a press with a tool does. */
  press(tool: BoxTool | LineTool, at: Point): Press {
    const { canvas, newId, made, drawn } = this.#ports;
    const id = newId();
    if (drawsLine(tool)) return { begin: (from) => lining(tool, { id, from, scale: canvas.camera.scale }), click: nothing, dropped: drawn };
    return {
      begin: (from) => making(tool, { id, from }),
      click: () => {
        this.place(tool, at);
      },
      dropped: made,
    };
  }
}
