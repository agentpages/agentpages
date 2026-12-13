import type { State } from "@agentpages/client";
import { type DeckReading, type Slide, WORDS } from "@agentpages/deck";
import { type Cancel, DECK, MAIN, SLIDES, type Timers } from "@agentpages/protocol";
import type { WordsOfSlide } from "../words/words.js";
import { type DeckStep, Edits, type StepFault } from "./edits.js";
import type { StepPlace } from "./history.js";

/** A deck as a commit left it. What did not change since the last one is the same object. */
export interface DeckNow {
  /** Undefined when nobody wrote the deck yet. */
  deck: DeckReading | undefined;
  /** A slide that is in the deck and that nobody wrote yet is undefined. */
  slide: (id: string) => Slide | undefined;
  /** What the elements of a slide hold, and its notes. */
  words: (id: string) => WordsOfSlide;
}

export interface FeedPorts {
  state: State;
  timers: Timers;
  random: () => number;
  /** How long to wait before reading anew what could not be read. */
  retryMs: number;
}

export interface FeedListener {
  /** Called when the deck was read, and after each commit that changes it. */
  show: (now: DeckNow) => void;
  /** Whether what others write arrives. */
  current: (isCurrent: boolean) => void;
  /** Called when the Store refuses what a person did. The deck is then read anew, without that. */
  refused: (fault: StepFault) => void;
}

const nothing = (): void => {};

/** Follows every document of a deck through one log, so that a commit over several slides is shown as one. */
export class DeckFeed {
  readonly #ports: FeedPorts;
  readonly #to: FeedListener;
  #edits: Edits;
  #stop: Cancel = nothing;
  /** Whether what is shown is the copy that a step is done to. */
  #isShown = false;
  /** The last reading of every document. What is on its way to one before it is dropped. */
  #reading = Symbol("reading");

  constructor(ports: FeedPorts, to: FeedListener) {
    this.#ports = ports;
    this.#to = to;
    this.#edits = this.#unedited();
  }

  follow(): void {
    this.#stop = this.#ports.state.follow(
      { scope: "page", collections: [DECK, SLIDES, WORDS] },
      {
        reset: (documents) => {
          this.#reading = Symbol("reading");
          void this.#took(this.#edits.copy.addAll(documents));
        },
        apply: ({ changes }) => {
          void this.#took(changes.map((change) => this.#edits.copy.change(change)));
        },
        current: this.#to.current,
      },
    );
  }

  get canUndo(): boolean {
    return this.#edits.history.canUndo;
  }

  get canRedo(): boolean {
    return this.#edits.history.canRedo;
  }

  /** Does a step and shows it at once. Nothing can be done while the deck is read anew after a refusal. */
  do(step: DeckStep): void {
    if (!this.#isShown) return;
    this.#edits.do(step);
    this.#show();
  }

  /** Takes back or does again the last step of the person, and shows that. Returns where it was, if there was one. */
  turn(way: "undo" | "redo"): StepPlace | undefined {
    if (!this.#isShown) return undefined;
    const place = this.#edits.turn(way);
    this.#show();
    return place;
  }

  #unedited(): Edits {
    return new Edits({
      ...this.#ports,
      refused: (fault) => {
        this.#stop();
        this.#reading = Symbol("reading");
        this.#edits = this.#unedited();
        this.#isShown = false;
        this.#to.refused(fault);
        this.follow();
      },
    });
  }

  #show(): void {
    const { copy } = this.#edits;
    this.#isShown = true;
    this.#to.show({ deck: copy.deck(MAIN), slide: (id) => copy.slide(id), words: (id) => copy.words.of(id) });
  }

  async #took(reads: Promise<boolean>[]): Promise<void> {
    const reading = this.#reading;
    const read = await Promise.all(reads);
    if (reading !== this.#reading) return;
    if (!read.every(Boolean)) this.#again();
    else if (this.#edits.copy.isRead) this.#show();
  }

  /** Reads the deck anew after a while. */
  #again(): void {
    this.#stop();
    this.#reading = Symbol("reading");
    this.#to.current(false);
    this.#ports.timers.after(this.#ports.retryMs, () => {
      this.follow();
    });
  }
}
