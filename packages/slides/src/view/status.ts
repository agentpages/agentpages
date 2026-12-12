import type { Cancel, Timers } from "@agentpages/protocol";
import { make } from "../dom/make.js";

/** How long a person waits for a deck before they are told of it. */
const PATIENCE_MS = 2000;

/** Says how the deck is, when there is something to say. */
export class Status {
  readonly element: HTMLElement = make("p", { attributes: { role: "status", class: "status" } });
  readonly #stop: Cancel;
  #isLoaded = false;

  constructor(timers: Timers) {
    this.#stop = timers.after(PATIENCE_MS, () => {
      if (!this.#isLoaded) this.element.textContent = "Loading…";
    });
  }

  loaded(): void {
    if (!this.#isLoaded) this.element.textContent = "";
    this.#isLoaded = true;
  }

  current(isCurrent: boolean): void {
    if (this.#isLoaded || !isCurrent) this.element.textContent = isCurrent ? "" : "Offline";
  }

  close(): void {
    this.#stop();
  }
}
