import { followPointer, type PointerNow } from "../../arrange/gesture/follow.js";
import { minus, type Point } from "../../arrange/geometry/area.js";
import type { GripHandle, Overlay } from "../../arrange/overlay/overlay.js";
import { cursorOf } from "../../arrange/resize/handles.js";
import type { HandNow } from "../act/act.js";
import type { SlideScene } from "../scene/scene.js";
import { clicked } from "./click.js";
import type { Begin } from "./doing.js";
import { framing, gripping, moving } from "./drags.js";
import { type StageParts, type Under, underPointer } from "./under.js";

type PointerPorts = StageParts & { overlay: Overlay };

const nothing = (): void => {};

/** What a pointer does on the stage: selects, moves, resizes, turns, and draws a frame around what to select. */
class StagePointer {
  readonly #parts: PointerPorts;

  constructor(parts: PointerPorts) {
    this.#parts = parts;
  }

  follow(): void {
    const { element } = this.#parts.stage;
    element.addEventListener("pointerdown", this.#pressed);
    this.#parts.overlay.onHandle(this.#gripped);
  }

  readonly #pressed = (event: PointerEvent): void => {
    const scene = this.#sceneFor(event);
    if (scene === undefined) return;
    const { stage, edited } = this.#parts;
    const under = underPointer(scene, { ...this.#parts, event });
    const { picked, held, isGround } = under;
    if (held === undefined && picked !== undefined && !isGround && !event.shiftKey) edited.select([picked]);
    this.#follow(event, {
      cursor: isGround ? "default" : "move",
      begin: (from) => (isGround ? framing(under, { from, beside: event.shiftKey ? edited.selected : [] }) : this.#moving(under)),
      click: () => {
        if (under.link !== undefined && (event.metaKey || event.ctrlKey)) stage.openLink(under.link);
        else edited.select(clicked(under, { selected: edited.selected, isAdding: event.shiftKey }));
      },
    });
  };

  readonly #gripped = (handle: GripHandle, event: PointerEvent): void => {
    const scene = this.#sceneFor(event);
    if (scene === undefined) return;
    event.stopPropagation();
    const ids = this.#parts.edited.selected;
    const [first = ""] = ids;
    this.#follow(event, {
      cursor: handle === "turn" ? "grabbing" : cursorOf(handle, scene.areaOf(first).angle),
      begin: (from) => gripping(handle, { ids, from }),
      click: nothing,
    });
  };

  /** The slide that a press is for, once it has the keys too. */
  #sceneFor(event: PointerEvent): SlideScene | undefined {
    if (!this.#parts.stage.isHeld || event.button !== 0 || !event.isPrimary) return undefined;
    event.preventDefault();
    this.#parts.stage.focus();
    return this.#parts.edited.scene;
  }

  /** Takes along all that is selected, and what was pressed. */
  #moving({ held, picked }: Under): Begin {
    const { edited } = this.#parts;
    if (held === undefined && picked !== undefined) edited.select([...edited.selected, picked]);
    return moving(edited.selected);
  }

  #follow(pressed: PointerEvent, { cursor, begin, click }: { cursor: string; begin: (from: Point) => Begin; click: () => void }): void {
    const from = this.#onSlide({ x: pressed.clientX, y: pressed.clientY });
    const { box, element } = this.#parts.stage;
    const end = (): void => {
      box.style.cursor = "";
      element.style.cursor = "";
    };
    followPointer({
      on: box,
      pressed,
      click,
      begin: () => {
        box.style.cursor = cursor;
        this.#parts.edited.start(begin(from));
        return {
          move: (now) => {
            this.#parts.edited.move(this.#handAt(now, from));
          },
          drop: () => {
            end();
            this.#parts.edited.drop();
          },
          cancel: () => {
            end();
            this.#parts.edited.cancel();
          },
        };
      },
    });
  }

  #onSlide({ x, y }: Point): Point {
    const { origin, scale } = this.#parts.stage.view.layout();
    return { x: (x - origin.x) / scale, y: (y - origin.y) / scale };
  }

  #handAt({ at, shift, alt }: PointerNow, from: Point): HandNow {
    const there = this.#onSlide(at);
    return { at: there, by: minus(there, from), shift, alt };
  }
}

/** Lets a pointer change the slide on a stage. */
export const followPointers = (ports: PointerPorts): void => {
  new StagePointer(ports).follow();
};
