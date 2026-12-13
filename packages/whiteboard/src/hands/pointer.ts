import { cursorOf, followPointer, type GripHandle, type HandNow, minus, pickedWithin, type Point, type PointerNow } from "@agentpages/parts";
import { rebinding } from "./line.js";
import { Maker, type MakerPorts } from "./maker.js";
import { type HeightOf, sightOf, stretching } from "./move.js";
import { followHover } from "./hover.js";
import { picking } from "./picker.js";
import { nothing, type Press } from "./press.js";
import type { BoardTool } from "./tools.js";
import { underAt, type UnderPointer } from "./under.js";

export interface PointerPorts extends MakerPorts {
  heightOf: HeightOf;
  tool: () => BoardTool;
  /** Lets a person type in an element. */
  type: (id: string) => void;
}

/** What a pointer does on a board: selects, moves, resizes, makes things, and draws a frame around what to select. */
export class BoardPointer {
  readonly #ports: PointerPorts;
  readonly #maker: Maker;
  #cancel = nothing;

  constructor(ports: PointerPorts) {
    this.#ports = ports;
    this.#maker = new Maker(ports);
  }

  follow(): void {
    followHover(this.#ports);
    const { canvas } = this.#ports;
    const { element } = canvas;
    element.addEventListener("pointerdown", (event) => {
      const tool = this.#ports.tool();
      if (event.button !== 0 || !event.isPrimary || tool === "hand") return;
      this.#follow(event, tool === "select" ? picking(this.#ports, { under: this.#under(event), isAdding: event.shiftKey, isCopying: event.altKey }) : this.#maker.press(tool, canvas.pointerAt(event).at));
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
    this.#follow(event, { cursor: cursorOf(handle, 0), begin: () => stretching(held, { handle, heightOf: this.#ports.heightOf }), click: nothing });
  };

  /** Follows an end of the line that is selected. */
  readonly pull = (end: "from" | "to", { event, other }: { event: PointerEvent; other: Point }): void => {
    const { session, canvas } = this.#ports;
    const [id] = session.selected;
    if (event.button !== 0 || !event.isPrimary || id === undefined) return;
    event.stopPropagation();
    this.#follow(event, { begin: () => rebinding(id, { end, other, scale: canvas.camera.scale }), click: nothing });
  };

  /** Gives up what the pointer does, as two fingers take hold of the board. */
  cancel(): void {
    this.#cancel();
  }

  /** Goes into a group that is double-clicked, then into the words of an element. On empty board it begins new ones. */
  #enter(event: MouseEvent): void {
    const { session, canvas, type, tool } = this.#ports;
    if (tool() !== "select") return;
    const { path, held } = this.#under(event);
    if (held === undefined) {
      if (path.length === 0) this.#maker.place("text", canvas.pointerAt(event).at);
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
