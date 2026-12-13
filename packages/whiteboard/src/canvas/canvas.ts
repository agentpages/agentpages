import { make } from "@agentpages/parts";
import type { BoardBox, BoardPoint, Cancel, Timers } from "@agentpages/protocol";
import { around, type Camera, fitted, isInside, type Motion, moved, onBoard, resized, type ViewSize, seenBy } from "./camera.js";
import { Grid } from "./grid.js";
import { followHand, type HandPorts } from "./hand.js";
import { stepFrom } from "./steps.js";

/** How long after the last move the board is drawn sharp. */
const REST_MS = 150;

/** What is on a canvas. */
export interface World {
  element: HTMLElement;
  /** What all of it fills. None when nothing is there. */
  box: () => BoardBox | undefined;
  /** Shows what is in a part of the board or touches it, and hides all else. */
  show: (part: BoardBox) => void;
}

export interface CanvasPorts extends Pick<HandPorts, "holds" | "took"> {
  world: World;
  timers: Timers;
  /** Called when another part of the board is seen, or at another size. */
  looked: (camera: Camera) => void;
}

/** Where a pointer is on a board. */
export interface BoardPointer {
  at: BoardPoint;
  /** The id of the element that is under it, if any is. */
  element: string | undefined;
}

const NOWHERE: Camera = { x: 0, y: 0, scale: 1 };

const NO_ROOM: ViewSize = { width: 0, height: 0 };

const px = (value: number): string => `${String(value)}px`;

/** The plane that a board lies on, which a person moves under the view. It fills the view, so a place in one is the same in the other. */
export class Canvas {
  readonly element: HTMLElement;
  readonly #ports: CanvasPorts;
  readonly #grid = new Grid();
  #camera = NOWHERE;
  #room = NO_ROOM;
  /** The part of the board outside of which all is hidden. None when something on it was not looked at yet. */
  #shown: BoardBox | undefined;
  /** Whether the whole board stays in sight as it grows. */
  #isWhole = true;
  #wasEmpty = true;
  #rest: Cancel = () => {};

  constructor(ports: CanvasPorts) {
    this.#ports = ports;
    this.element = make("div", { attributes: { class: "canvas" }, children: [this.#grid.element, ports.world.element] });
    followHand(this.element, {
      move: (motion) => {
        this.move(motion);
      },
      holds: ports.holds,
      took: ports.took,
    });
    new ResizeObserver((entries) => {
      for (const { contentRect } of entries) this.#resize(contentRect);
    }).observe(this.element);
  }

  get camera(): Camera {
    return this.#camera;
  }

  /** The part of the board that is in sight. */
  get seen(): BoardBox {
    return seenBy(this.#camera, this.#room);
  }

  /** Where a pointer is on the board, and on what. */
  pointerAt({ clientX, clientY }: Pick<MouseEvent, "clientX" | "clientY">): BoardPointer {
    const under = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-id]");
    return { at: this.onBoard({ x: clientX, y: clientY }), element: under?.dataset.id };
  }

  /** The point of the board at a point of the view. */
  onBoard(at: BoardPoint): BoardPoint {
    return onBoard(this.#camera, at);
  }

  /** Moves the board as a person does. */
  move(motion: Motion): void {
    this.#isWhole = false;
    this.#go(moved(this.#camera, motion));
  }

  /** Makes everything so many times as large, about the middle of the view. */
  zoomBy(by: number): void {
    const middle = { x: this.#room.width / 2, y: this.#room.height / 2 };
    this.move({ from: middle, to: middle, by });
  }

  /** Goes to the next size up or down, or to 100%. */
  zoomTo(size: "in" | "out" | "actual"): void {
    const { scale } = this.#camera;
    this.zoomBy((size === "actual" ? 1 : stepFrom(scale, size)) / scale);
  }

  /** Moves the view by a share of its size. */
  step([across, down]: readonly [number, number]): void {
    const { width, height } = this.#room;
    this.move({ from: { x: 0, y: 0 }, to: { x: -across * width, y: -down * height }, by: 1 });
  }

  /** Brings a part of the board into view, in the middle. */
  lookAt(box: BoardBox): void {
    this.#isWhole = false;
    this.#go(fitted(box, this.#room));
  }

  /** Brings all of the board into view, where it stays until a person moves or changes it. */
  fit(): void {
    this.#isWhole = true;
    this.#go(this.#whole());
  }

  /** Leaves the board where it is, also when it grows. */
  stay(): void {
    this.#isWhole = false;
  }

  /** Called when what is on the board changed. */
  changed(): void {
    const [box, seen] = [this.#ports.world.box(), this.seen];
    const isOutside = box !== undefined && (this.#wasEmpty || !isInside(box, seen));
    this.#wasEmpty = box === undefined;
    this.#shown = undefined;
    if (this.#isWhole && isOutside) this.fit();
    else this.#show();
  }

  #whole(): Camera {
    const box = this.#ports.world.box();
    return box === undefined ? NOWHERE : fitted(box, this.#room);
  }

  #resize({ width, height }: ViewSize): void {
    const [was, now] = [this.#room, { width, height }];
    this.#room = now;
    this.#go(this.#isWhole ? this.#whole() : resized(this.#camera, { was, now }));
  }

  #go(camera: Camera): void {
    const { world, timers, looked } = this.#ports;
    this.#camera = camera;
    this.#rest();
    world.element.toggleAttribute("data-moving", true);
    this.#place([-camera.x * camera.scale, -camera.y * camera.scale]);
    if (this.#shown === undefined || !isInside(this.seen, this.#shown)) this.#show();
    looked(camera);
    this.#rest = timers.after(REST_MS, () => {
      this.#settle();
    });
  }

  /** Shows what is near, and hides the rest. While the board moves it is done only where more comes into sight, as it has the browser paint anew. */
  #show(): void {
    this.#shown = around(this.seen);
    this.#ports.world.show(this.#shown);
  }

  #place(corner: readonly [number, number]): void {
    const { scale } = this.#camera;
    this.#ports.world.element.style.transform = `translate(${px(corner[0])}, ${px(corner[1])}) scale(${String(scale)})`;
    this.#grid.place(corner, scale);
  }

  /** Puts the board on whole px, where words are sharp, and lets the browser draw it anew at its size. */
  #settle(): void {
    const { x, y, scale } = this.#camera;
    this.#place([Math.round(-x * scale), Math.round(-y * scale)]);
    this.#ports.world.element.style.setProperty("--px", String(1 / scale));
    this.#ports.world.element.toggleAttribute("data-moving", false);
    this.#grid.rest(scale);
    this.#show();
  }
}
