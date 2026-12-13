import type { Cancel, Timers } from "@agentpages/protocol";
import { make } from "../dom/make.js";
import { isFinal, type StepFault } from "../live/fault.js";

/** How long a person waits for a page before they are told of it. */
const PATIENCE_MS = 2000;

const nothing = (): void => {};

/** What is told of a page that a view follows. */
export interface FollowedPage<T> {
  /** Called with the page once it was read, and after each change of it. */
  show: (now: T) => void;
  /** Whether what others write arrives. */
  current: (isCurrent: boolean) => void;
  /** Called when the Store refuses what a person did. The page is then read anew, without that. */
  refused: (fault: StepFault) => void;
}

/** Says how the page is, when there is something to say. */
export class Status {
  readonly element: HTMLElement = make("p", { attributes: { role: "status", class: "status" } });
  #isLoaded = false;
  #isLate = false;
  #isCurrent = true;
  #saving: "saved" | "saving" | "slow" = "saved";
  #isAnswered = true;
  #fault = "";
  #stopWaiting: Cancel = nothing;
  readonly #timers: Timers;

  constructor(timers: Timers) {
    this.#timers = timers;
    timers.after(PATIENCE_MS, () => {
      this.#isLate = true;
      this.#say();
    });
  }

  /** Called with how many changes of this person the Store does not have yet, and whether none of them went without an answer. */
  unsent(count: number, isAnswered: boolean): void {
    this.#stopWaiting();
    this.#isAnswered = isAnswered;
    this.#saving = count === 0 ? "saved" : "saving";
    if (this.#saving !== "saved") this.#fault = "";
    this.#stopWaiting = this.#saving === "saved" ? nothing : this.#timers.after(PATIENCE_MS, () => {
      this.#saving = "slow";
      this.#say();
    });
    this.#say();
  }

  /** Tells of something that could not be done, until the next change of this person. */
  tell(words: string): void {
    this.#fault = words;
    this.#say();
  }

  /** What to tell of a page that is followed, so that this says how it is. `closed` is called when the Store takes nothing more. */
  following<T>({ show, closed }: { show: (now: T) => void; closed: () => void }): FollowedPage<T> {
    return {
      show: (now) => {
        this.#isLoaded = true;
        this.#say();
        show(now);
      },
      current: (isCurrent) => {
        this.#isCurrent = isCurrent;
        this.#say();
      },
      refused: (fault) => {
        const isClosed = isFinal(fault);
        this.tell(isClosed ? "Read only. Your last changes are not saved." : "Your last change could not be saved.");
        if (isClosed) closed();
      },
    };
  }

  #say(): void {
    const isWaiting = this.#isLate && !this.#isLoaded;
    const told: [boolean, string][] = [
      [this.#fault !== "", this.#fault],
      [!this.#isCurrent || !this.#isAnswered, this.#saving === "saved" ? "Offline" : "Offline, will save when reconnected"],
      [isWaiting, "Loading…"],
      [this.#saving === "slow", "Saving…"],
    ];
    this.element.textContent = told.find(([applies]) => applies)?.[1] ?? "";
  }
}
