import type { Cancel } from "@agentpages/protocol";
import type { Point } from "../geometry/area.js";

/** Where the pointer is in the window, and the keys held with it. */
export interface PointerNow {
  at: Point;
  shift: boolean;
  alt: boolean;
}

/** What a drag does. */
export interface DragActs {
  /** Called at most once for each picture that the browser draws, and before `drop`. */
  move: (now: PointerNow) => void;
  drop: () => void;
  /** Called in place of `drop` when the drag is given up. */
  cancel: () => void;
}

export interface DragStart {
  /** What hears of the pointer, wherever that goes. */
  on: HTMLElement;
  pressed: PointerEvent;
  /** Called once the pointer went far enough to be no click. */
  begin: () => DragActs;
  /** Called when the pointer is let go before that. */
  click: () => void;
}

/** How far a pointer goes before it drags, in px. A finger is less steady than a mouse. */
const slackOf = ({ pointerType }: PointerEvent): number => (pointerType === "mouse" ? 3 : 8);

const nowOf = ({ clientX, clientY, shiftKey, altKey }: PointerEvent): PointerNow => ({ at: { x: clientX, y: clientY }, shift: shiftKey, alt: altKey });

const isHeldKey = (key: string): boolean => key === "Shift" || key === "Alt";

/** One pointer from when it was pressed until it is let go. */
class Follower {
  readonly #start: DragStart;
  readonly #ends = new AbortController();
  #now: PointerNow;
  #acts: DragActs | undefined;
  #pending: { frame: number; show: () => void } | undefined;

  constructor(start: DragStart) {
    this.#start = start;
    this.#now = nowOf(start.pressed);
    const { on, pressed } = start;
    const { signal } = this.#ends;
    on.setPointerCapture(pressed.pointerId);
    on.addEventListener("pointermove", this.#moved, { signal });
    on.addEventListener("pointerup", this.#released, { signal });
    on.addEventListener("lostpointercapture", this.cancel, { signal });
    window.addEventListener("keydown", this.#key, { signal, capture: true });
    window.addEventListener("keyup", this.#key, { signal, capture: true });
  }

  readonly cancel = (): void => {
    this.#finish()?.cancel();
  };

  readonly #moved = (event: PointerEvent): void => {
    if (event.pointerId !== this.#start.pressed.pointerId) return;
    this.#now = nowOf(event);
    if (this.#acts === undefined && !this.#isFar()) return;
    this.#schedule((this.#acts ??= this.#start.begin()));
  };

  readonly #released = (event: PointerEvent): void => {
    if (event.pointerId !== this.#start.pressed.pointerId) return;
    this.#pending?.show();
    const acts = this.#finish();
    if (acts === undefined) this.#start.click();
    else acts.drop();
  };

  /** No key does anything else during a drag. Escape gives it up. */
  readonly #key = (event: KeyboardEvent): void => {
    if (this.#acts === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") this.cancel();
    else if (isHeldKey(event.key)) {
      this.#now = { ...this.#now, shift: event.shiftKey, alt: event.altKey };
      this.#schedule(this.#acts);
    }
  };

  #schedule(acts: DragActs): void {
    if (this.#pending !== undefined) return;
    const show = (): void => {
      this.#pending = undefined;
      acts.move(this.#now);
    };
    this.#pending = { frame: requestAnimationFrame(show), show };
  }

  #isFar(): boolean {
    const { pressed } = this.#start;
    return Math.hypot(this.#now.at.x - pressed.clientX, this.#now.at.y - pressed.clientY) >= slackOf(pressed);
  }

  /** Hears of nothing more, and gives what the drag did, if it was one. */
  #finish(): DragActs | undefined {
    this.#ends.abort();
    if (this.#pending !== undefined) cancelAnimationFrame(this.#pending.frame);
    this.#pending = undefined;
    const acts = this.#acts;
    this.#acts = undefined;
    return acts;
  }
}

/** Follows a pressed pointer until it is let go: a click or a drag. */
export const followPointer = (start: DragStart): Cancel => new Follower(start).cancel;
