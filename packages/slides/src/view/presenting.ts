import type { Cancel, Timers } from "@agentpages/protocol";

/** How long a pointer rests in a show before it hides, and the buttons with it. */
const REST_MS = 2000;

const enter = async (): Promise<void> => {
  if (document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
};

const leave = async (): Promise<void> => {
  if (document.fullscreenElement !== null) await document.exitFullscreen();
};

export interface PresentingPorts {
  element: HTMLElement;
  timers: Timers;
  /** Called when a person leaves full screen by the browser's own means. */
  left: () => void;
}

/** Gives a show all of the screen. Where the browser gives none, the show fills the view. */
export class Presenting {
  readonly #ports: PresentingPorts;
  #isShow = false;
  #stop: Cancel = () => {};

  constructor(ports: PresentingPorts) {
    this.#ports = ports;
    document.addEventListener("fullscreenchange", this.#changed);
    ports.element.addEventListener("pointermove", () => {
      this.#wake();
    });
  }

  set(isShow: boolean): void {
    if (isShow === this.#isShow) return;
    this.#isShow = isShow;
    this.#ports.element.dataset.mode = isShow ? "show" : "browse";
    this.#wake();
    void (isShow ? enter() : leave());
  }

  close(): void {
    this.#stop();
    document.removeEventListener("fullscreenchange", this.#changed);
  }

  readonly #changed = (): void => {
    if (this.#isShow && document.fullscreenElement === null) this.#ports.left();
  };

  #wake(): void {
    const { element, timers } = this.#ports;
    this.#stop();
    delete element.dataset.idle;
    if (!this.#isShow) return;
    this.#stop = timers.after(REST_MS, () => {
      element.dataset.idle = "true";
    });
  }
}
