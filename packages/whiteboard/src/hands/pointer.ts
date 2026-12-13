import { cursorOf, followPointer, type GripHandle, type HandNow, minus, pickedWithin, type Point, type PointerNow, toggled } from "@agentpages/parts";
import type { Canvas } from "../canvas/canvas.js";
import type { Scene } from "../draw/scene.js";
import type { BeginGesture } from "../session/outcome.js";
import type { Session } from "../session/session.js";
import { framing } from "./frame.js";
import { madeAt, making } from "./make.js";
import { moving, sightOf, stretching } from "./move.js";
import { type BoardTool, type BoxTool, makesBox } from "./tools.js";
import { underAt, type UnderPointer } from "./under.js";

export interface PointerPorts {
  canvas: Canvas;
  scene: Scene;
  session: Session;
  tool: () => BoardTool;
  /** Called when something was made with a tool. */
  made: (ids: readonly string[]) => void;
  /** Lets a person type in an element. */
  type: (id: string) => void;
}

/** What a drag does, and what a press does that is no drag. */
interface Press {
  cursor?: string;
  begin: (from: Point) => BeginGesture;
  click: () => void;
  dropped?: (made: readonly string[]) => void;
}

const nothing = (): void => {};

/** What a pointer does on a board: selects, moves, resizes, makes things, and draws a frame around what to select. */
export class BoardPointer {
  readonly #ports: PointerPorts;
  #cancel = nothing;

  constructor(ports: PointerPorts) {
    this.#ports = ports;
  }

  follow(): void {
    const { element } = this.#ports.canvas;
    element.addEventListener("pointerdown", (event) => {
      const tool = this.#ports.tool();
      if (event.button !== 0 || !event.isPrimary || tool === "hand") return;
      this.#follow(event, makesBox(tool) ? this.#making(tool, event) : this.#selecting(event));
    });
    element.addEventListener("dblclick", (event) => {
      this.#enter(event);
    });
  }

  /** Follows a handle of what is selected. */
  readonly grip = (handle: GripHandle, event: PointerEvent): void => {
    if (event.button !== 0 || !event.isPrimary || handle === "turn") return;
    event.stopPropagation();
    const held = { ids: this.#ports.session.selected, sight: sightOf(this.#ports) };
    this.#follow(event, { cursor: cursorOf(handle, 0), begin: () => stretching(held, handle), click: nothing });
  };

  /** Gives up what the pointer does, as two fingers take hold of the board. */
  cancel(): void {
    this.#cancel();
  }

  #selecting(event: PointerEvent): Press {
    const { session } = this.#ports;
    const [under, isAdding] = [this.#under(event), event.shiftKey];
    const { held, picked } = under;
    if (held === undefined && picked !== undefined && !isAdding) session.select([picked]);
    return {
      begin: (from) => {
        if (picked === undefined) return framing({ from, within: session.around.at(-1) ?? null, beside: isAdding ? session.selected : [] });
        if (held === undefined && isAdding) session.select([...session.selected, picked]);
        return moving({ ids: session.selected, sight: sightOf(this.#ports) });
      },
      click: () => {
        if (isAdding) session.select(picked === undefined ? session.selected : toggled(session.selected, picked));
        else session.select(picked === undefined ? [] : [picked]);
      },
    };
  }

  #making(tool: BoxTool, event: PointerEvent): Press {
    const { session, canvas, made } = this.#ports;
    return {
      begin: (from) => making(tool, from),
      click: () => {
        made(session.run([madeAt(tool, canvas.pointerAt(event).at)]));
      },
      dropped: made,
    };
  }

  /** Goes into a group that is double-clicked, then into the words of an element. On empty board it begins new ones. */
  #enter(event: MouseEvent): void {
    const { session, canvas, type, made, tool } = this.#ports;
    if (tool() !== "select") return;
    const { path, held } = this.#under(event);
    if (held === undefined) {
      if (path.length === 0) made(session.run([madeAt("text", canvas.pointerAt(event).at)]));
      return;
    }
    const inner = pickedWithin(path, held);
    if (inner === held) type(held);
    else session.select([inner]);
  }

  #under(event: MouseEvent): UnderPointer {
    const { canvas, session } = this.#ports;
    return underAt(session, canvas.pointerAt(event).element);
  }

  #follow(pressed: PointerEvent, { cursor = "", begin, click, dropped = nothing }: Press): void {
    const { canvas, session } = this.#ports;
    const { element } = canvas;
    const from = canvas.pointerAt(pressed).at;
    this.#cancel = followPointer({
      on: element,
      pressed,
      click,
      begin: () => {
        element.style.cursor = cursor;
        session.start(begin(from));
        return {
          move: (now) => {
            session.move(this.#handAt(now, from));
          },
          drop: () => {
            element.style.cursor = "";
            dropped(session.drop());
          },
          cancel: () => {
            element.style.cursor = "";
            session.cancel();
          },
        };
      },
    });
  }

  #handAt({ at, shift, alt }: PointerNow, from: Point): HandNow {
    const there = this.#ports.canvas.onBoard(at);
    return { at: there, by: minus(there, from), shift, alt };
  }
}
