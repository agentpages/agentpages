import type { State } from "@agentpages/client";
import { type DeckReading, type HeldWords, type Slide } from "@agentpages/deck";
import type { FollowedPage } from "@agentpages/parts";
import { type Cancel, DATA, DECK, MAIN, SLIDES, type Timers, WORDS } from "@agentpages/protocol";
import type { Copy } from "./copy.js";
import { glimpseOf } from "./glimpse.js";
import { createIds } from "./ids.js";
import { type DeckStep, Edits } from "./edits.js";
import type { StepPlace } from "./history.js";

/** A deck as a commit left it. What did not change since the last one is the same object. */
export interface DeckNow {
  /** The commit that left it so. Undefined of a first look, which has the first slide alone. */
  seq: number | undefined;
  /** Undefined when nobody wrote the deck yet. */
  deck: DeckReading | undefined;
  /** A slide that is in the deck and that nobody wrote yet is undefined. */
  slide: (id: string) => Slide | undefined;
  /** What the elements of a slide hold, and its notes. Undefined as `slide` is. */
  words: (id: string) => HeldWords | undefined;
}

export interface FeedPorts {
  state: State;
  timers: Timers;
  random: () => number;
  /** How long to wait before reading anew what could not be read. */
  retryMs: number;
}

const nothing = (): void => {};

const nowIn = (copy: Copy, seq?: number): DeckNow => ({ seq, deck: copy.deck(MAIN), slide: (id) => copy.slide(id), words: (id) => copy.words(id) });

/** Follows every document of a deck through one log, so that a commit over several slides is shown as one. */
export class DeckFeed {
  readonly #ports: FeedPorts;
  readonly #to: FollowedPage<DeckNow>;
  #edits: Edits;
  #stop: Cancel = nothing;
  /** Whether what is shown is the copy that a step is done to. */
  #isShown = false;
  /** The last reading of every document. What is on its way to one before it is dropped. */
  #reading = Symbol("reading");
  /** The last commit that the copy has. */
  #seq = 0;

  constructor(ports: FeedPorts, to: FollowedPage<DeckNow>) {
    this.#ports = ports;
    this.#to = to;
    this.#edits = this.#unedited();
  }

  /** Shows the first slide as soon as it can, and then the deck and all that becomes of it. */
  follow(): void {
    void this.#glimpse();
    this.#follow();
  }

  #follow(): void {
    this.#stop = this.#ports.state.follow(
      { scope: "page", collections: [DECK, SLIDES, WORDS, DATA], states: true },
      {
        reset: (documents, seq) => {
          this.#seq = seq;
          this.#reading = Symbol("reading");
          void this.#took(this.#edits.copy.addAll(documents));
        },
        apply: ({ changes, seq }) => {
          this.#seq = seq;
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

  /** Makes ids that nothing in the deck has or had. */
  readonly newIds = (): (() => string) => createIds(this.#edits.copy.ids, this.#ports.random);

  #unedited(): Edits {
    return new Edits({
      ...this.#ports,
      refused: (fault) => {
        this.#stop();
        this.#reading = Symbol("reading");
        this.#edits = this.#unedited();
        this.#isShown = false;
        this.#to.refused(fault);
        this.#follow();
      },
    });
  }

  async #glimpse(): Promise<void> {
    const copy = await glimpseOf(this.#ports.state);
    if (copy !== undefined && !this.#isShown) this.#to.show(nowIn(copy));
  }

  #show(): void {
    this.#isShown = true;
    this.#to.show(nowIn(this.#edits.copy, this.#seq));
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
      this.#follow();
    });
  }
}
