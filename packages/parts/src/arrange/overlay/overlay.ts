import type { Area, Point } from "../geometry/area.js";
import type { TurnedArea } from "../geometry/turn.js";
import { cursorOf, HANDLES, type HandleName, REACHES } from "../resize/handles.js";
import type { GuideLine } from "../snap/snap.js";
import { ElementPool } from "./pool.js";

/** Where a drawing is in the overlay: px of the overlay for each of its own, and where it begins. */
export interface Projection {
  scale: number;
  origin: Point;
}

/** What to show over a drawing, in px of the drawing. */
export interface OverlayMarks {
  /** What a click would pick. */
  hover: readonly TurnedArea[];
  /** What is selected. */
  outlines: readonly TurnedArea[];
  /** The box that the handles are on. One that is only widened has none that would make it higher alone. */
  grip: { area: TurnedArea; canTurn: boolean; isOnlyWidened?: boolean } | undefined;
  guides: readonly GuideLine[];
  /** A frame that is being drawn around things. */
  marquee: readonly Area[];
  /** Where something goes when it is dropped. */
  slots: readonly Area[];
}

export const NO_MARKS: OverlayMarks = { hover: [], outlines: [], grip: undefined, guides: [], marquee: [], slots: [] };

/** A handle by what it does: resizes from a side or a corner, or turns. */
export type GripHandle = HandleName | "turn";

/** The least that a side of a box is on the screen for the handles in its middle to have room. */
const ROOMY = 48;

const put = (element: HTMLElement, [{ left, top, width, height }, angle]: [Area, number]): void => {
  element.style.width = `${String(width)}px`;
  element.style.height = `${String(height)}px`;
  element.style.transform = `translate(${String(left)}px, ${String(top)}px) rotate(${String(angle)}deg)`;
};

const areaOfGuide = ({ axis, at, from, to }: GuideLine): Area => (axis === "x" ? { left: at, top: from, width: 0, height: to - from } : { left: from, top: at, width: to - from, height: 0 });

const isCorner = (handle: HandleName): boolean => REACHES[handle].x !== 0 && REACHES[handle].y !== 0;

/** Whether the side that a handle is in the middle of is long enough to show it. */
const hasRoom = (handle: HandleName, { width, height }: Area): boolean => isCorner(handle) || (REACHES[handle].x === 0 ? width : height) >= ROOMY;

interface Grip {
  element: HTMLElement;
  handles: Map<GripHandle, HTMLElement>;
}

const gripIn = (parent: HTMLElement): Grip => {
  const element = Object.assign(document.createElement("div"), { className: "grip", hidden: true });
  const handles = new Map(
    ([...HANDLES, "turn"] as const).map((name): [GripHandle, HTMLElement] => {
      const handle = Object.assign(document.createElement("div"), { className: "handle" });
      handle.dataset.handle = name;
      element.append(handle);
      return [name, handle];
    }),
  );
  parent.append(element);
  return { element, handles };
};

/** Outlines, handles, guides and frames over a drawing. Only the handles take a pointer. */
export class Overlay {
  readonly element: HTMLElement = Object.assign(document.createElement("div"), { className: "overlay" });
  readonly #pools = {
    hover: new ElementPool(this.element, "hover"),
    outlines: new ElementPool(this.element, "outline"),
    marquee: new ElementPool(this.element, "marquee"),
    slots: new ElementPool(this.element, "slot"),
    guides: new ElementPool(this.element, "guide"),
  };
  readonly #grip = gripIn(this.element);

  constructor() {
    this.element.setAttribute("aria-hidden", "true");
  }

  /** Calls back for each press on a handle. */
  onHandle(pressed: (handle: GripHandle, event: PointerEvent) => void): void {
    for (const [name, handle] of this.#grip.handles) {
      handle.addEventListener("pointerdown", (event) => {
        pressed(name, event);
      });
    }
  }

  show({ hover, outlines, grip, guides, marquee, slots }: OverlayMarks, projection: Projection): void {
    const level = (element: HTMLElement, area: Area): void => {
      put(element, [this.#onScreen(area, projection), 0]);
    };
    const turned = (element: HTMLElement, area: TurnedArea): void => {
      put(element, [this.#onScreen(area, projection), area.angle]);
    };
    this.#pools.hover.show(hover, turned);
    this.#pools.outlines.show(outlines, turned);
    this.#pools.marquee.show(marquee, level);
    this.#pools.slots.show(slots, level);
    this.#pools.guides.show(guides.map(areaOfGuide), level);
    this.#showGrip(grip, projection);
  }

  #onScreen({ left, top, width, height }: Area, { scale, origin }: Projection): Area {
    return { left: origin.x + left * scale, top: origin.y + top * scale, width: width * scale, height: height * scale };
  }

  #showGrip(grip: OverlayMarks["grip"], projection: Projection): void {
    const { element, handles } = this.#grip;
    element.hidden = grip === undefined;
    if (grip === undefined) return;
    const { area, canTurn, isOnlyWidened = false } = grip;
    const onScreen = this.#onScreen(area, projection);
    put(element, [onScreen, area.angle]);
    for (const [name, handle] of handles) {
      handle.hidden = name === "turn" ? !canTurn : !hasRoom(name, onScreen) || (isOnlyWidened && REACHES[name].x === 0);
      if (name !== "turn") handle.style.cursor = cursorOf(name, area.angle);
    }
  }
}
