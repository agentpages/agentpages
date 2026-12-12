import type { Cancel, Timers } from "@agentpages/protocol";
import { enterFullScreen, leaveFullScreen, onFullScreenLeft } from "./full-screen.js";
import { watchPointer } from "./idle.js";

export interface PresentingPorts {
  element: HTMLElement;
  timers: Timers;
  /** Called when full screen is left, also by the browser's own means. */
  left: () => void;
}

/** Gives a show all of the screen, and hides a pointer that rests in it. */
export class Presenting {
  readonly #ports: PresentingPorts;
  #stop: Cancel | undefined;

  constructor(ports: PresentingPorts) {
    this.#ports = ports;
    onFullScreenLeft(ports.left);
  }

  set(isShow: boolean): void {
    const { element, timers } = this.#ports;
    if (isShow === (this.#stop !== undefined)) return;
    element.dataset.mode = isShow ? "show" : "browse";
    this.#stop?.();
    this.#stop = isShow ? watchPointer(element, timers) : undefined;
    void (isShow ? enterFullScreen() : leaveFullScreen());
  }
}
