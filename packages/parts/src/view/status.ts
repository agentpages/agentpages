import type { Cancel, Timers } from "@agentpages/protocol";
import { make } from "../dom/make.js";

/** How long a person waits for a page before they are told of it. */
const PATIENCE_MS = 2000;

const nothing = (): void => {};

/** Says how the page is, when there is something to say. */
export class Status {
  readonly element: HTMLElement = make("p", { attributes: { role: "status", class: "status" } });
  #isLoaded = false;
  #isLate = false;
  #isCurrent = true;
  #isSaved = true;
  #isSlow = false;
  #refusal = "";
  #stopWaiting: Cancel = nothing;
  readonly #timers: Timers;

  constructor(timers: Timers) {
    this.#timers = timers;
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

  /** Called when the Store did not take what this person did, with whether it will take nothing more. */
  refused(isFinal: boolean): void {
    this.#refusal = isFinal ? "Read only. Your last changes are not saved." : "Your last change could not be saved.";
    this.#say();
  }

  /** Called with how many changes of this person the Store does not have yet. */
  unsent(count: number): void {
    this.#stopWaiting();
    this.#isSaved = count === 0;
    if (!this.#isSaved) this.#refusal = "";
    this.#isSlow = false;
    this.#stopWaiting = this.#isSaved ? nothing : this.#timers.after(PATIENCE_MS, () => {
      this.#isSlow = true;
      this.#say();
    });
    this.#say();
  }

  #say(): void {
    const isWaiting = this.#isLate && !this.#isLoaded;
    const told: [boolean, string][] = [
      [this.#refusal !== "", this.#refusal],
      [!this.#isCurrent, this.#isSaved ? "Offline" : "Offline, will save when reconnected"],
      [isWaiting, "Loading…"],
      [!this.#isSaved && this.#isSlow, "Saving…"],
    ];
    this.element.textContent = told.find(([applies]) => applies)?.[1] ?? "";
  }
}
