import type { Cancel, Timers } from "@agentpages/protocol";
import { enterFullScreen, leaveFullScreen, onFullScreenLeft } from "./full-screen.js";
import { watchPointer } from "./idle.js";

export interface PresentingPorts {
  element: HTMLElement;
  timers: Timers;
  /** Called when a person leaves full screen by the browser's own means. */
  left: () => void;
}

/** Gives a show all of the screen, and hides a pointer that rests in it. */
export class Presenting {
  readonly #ports: PresentingPorts;
  #stops: Cancel[] = [];

  constructor(ports: PresentingPorts) {
    this.#ports = ports;
  }

  get #isShow(): boolean {
    return this.#stops.length > 0;
  }

  set(isShow: boolean): void {
    if (isShow === this.#isShow) return;
    const { element, timers, left } = this.#ports;
    element.dataset.mode = isShow ? "show" : "browse";
    this.close();
    if (isShow) this.#stops = [watchPointer(element, timers), onFullScreenLeft(left)];
    void (isShow ? enterFullScreen() : leaveFullScreen());
  }

  close(): void {
    for (const stop of this.#stops) stop();
    this.#stops = [];
  }
}
