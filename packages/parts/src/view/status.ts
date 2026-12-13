import type { Timers } from "@agentpages/protocol";
import { make } from "../dom/make.js";

/** How long a person waits for a page before they are told of it. */
const PATIENCE_MS = 2000;

/** Says how the page is, when there is something to say. */
export class Status {
  readonly element: HTMLElement = make("p", { attributes: { role: "status", class: "status" } });
  #isLoaded = false;
  #isLate = false;
  #isCurrent = true;

  constructor(timers: Timers) {
    timers.after(PATIENCE_MS, () => {
      this.#isLate = true;
      this.#say();
    });
  }

  /** Called when the page is there to be seen. */
  loaded(): void {
    this.#isLoaded = true;
    this.#say();
  }

  /** Called when what others write arrives, and when it no longer does. */
  current(isCurrent: boolean): void {
    this.#isCurrent = isCurrent;
    this.#say();
  }

  #say(): void {
    const isWaiting = this.#isLate && !this.#isLoaded;
    this.element.textContent = this.#isCurrent ? (isWaiting ? "Loading…" : "") : "Offline";
  }
}
