import type { State } from "@agentpages/client";
import { type DeckReading, type Slide, WORDS } from "@agentpages/deck";
import { type Cancel, DECK, MAIN, SLIDES, type Timers } from "@agentpages/protocol";
import type { SlideText } from "../words/words.js";
import { Copy } from "./copy.js";

/** A deck as a commit left it. What did not change since the last one is the same object. */
export interface DeckNow {
  /** The commit that left it so. */
  seq: number;
  /** Undefined when nobody wrote the deck yet. */
  deck: DeckReading | undefined;
  /** A slide that is in the deck and that nobody wrote yet is undefined. */
  slide: (id: string) => Slide | undefined;
  /** What the elements of a slide hold, and its notes. */
  text: (id: string) => SlideText;
}

export interface FeedPorts {
  state: State;
  timers: Timers;
  /** How long to wait before reading anew what could not be read. */
  retryMs: number;
}

export interface FeedListener {
  /** Called when the deck was read, and after each commit that changes it. */
  show: (now: DeckNow) => void;
  /** Whether what others write arrives. */
  current: (isCurrent: boolean) => void;
}

const nothing = (): void => {};

/** Follows every document of a deck through one log, so that a commit over several slides is shown as one. */
class Feed {
  readonly #ports: FeedPorts;
  readonly #to: FeedListener;
  #copy: Copy;
  #stop: Cancel = nothing;

  constructor(ports: FeedPorts, to: FeedListener) {
    this.#ports = ports;
    this.#to = to;
    this.#copy = new Copy(ports.state);
  }

  follow(): void {
    this.#stop = this.#ports.state.follow(
      { scope: "page", collections: [DECK, SLIDES, WORDS] },
      {
        reset: (documents, seq) => {
          const copy = this.#renewed(seq);
          void this.#took(copy, documents.map((document) => copy.add(document)));
        },
        apply: ({ changes, seq }) => {
          const copy = this.#copy;
          copy.seq = seq;
          void this.#took(copy, changes.map((change) => copy.change(change)));
        },
        current: this.#to.current,
      },
    );
  }

  /** A copy that holds nothing yet. What is on its way to the one before is dropped. */
  #renewed(seq?: number): Copy {
    this.#copy = new Copy(this.#ports.state, seq);
    return this.#copy;
  }

  async #took(copy: Copy, reads: Promise<boolean>[]): Promise<void> {
    const read = await Promise.all(reads);
    if (copy !== this.#copy) return;
    if (!read.every(Boolean)) this.#again();
    else if (copy.isRead) this.#to.show({ seq: copy.seq, deck: copy.deck(MAIN), slide: (id) => copy.slide(id), text: (id) => copy.text(id) });
  }

  /** Reads the deck anew after a while. */
  #again(): void {
    this.#stop();
    this.#renewed();
    this.#to.current(false);
    this.#ports.timers.after(this.#ports.retryMs, () => {
      this.follow();
    });
  }
}

/** Tells what a deck is, and each time that it changes. */
export const followDeck = (ports: FeedPorts, to: FeedListener): void => {
  new Feed(ports, to).follow();
};
