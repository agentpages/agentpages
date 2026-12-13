import { type Board, type BoardElement, ELEMENTS, type StoredProperties } from "@agentpages/board";
import type { Cancel, Timers } from "@agentpages/protocol";
import type { Camera } from "../canvas/camera.js";
import { type BeginGesture, NOTHING_DONE } from "../session/outcome.js";
import type { Session } from "../session/session.js";
import { holdsWords, type WordedElement, WordsField } from "./field.js";
import { Measure } from "./measure.js";

/** How long after the last key the words are saved, in ms. */
const IDLE_MS = 1000;

export interface TypingPorts {
  session: Session;
  timers: Timers;
  /** Hides the words of an element while a person types over them. */
  hideWords: (id?: string) => void;
  /** Takes back the last step for good. */
  unmake: () => void;
}

const nothing: Cancel = () => {};

/** A person who types in an element. Their words are shown at once, and saved whenever they pause and once they leave. */
export class Typing {
  readonly field: WordsField;
  readonly measure: Measure = new Measure();
  readonly #ports: TypingPorts;
  #id: string | undefined;
  /** Whether the element was made to be typed in and has no words yet. */
  #isNew = false;
  #stopWaiting = nothing;

  constructor(ports: TypingPorts) {
    this.#ports = ports;
    this.field = new WordsField({
      typed: () => {
        this.#typed();
      },
      left: () => {
        this.leave();
      },
    });
  }

  /** Lets a person type in an element, if it holds words. */
  open(id: string, isNew = false): void {
    const { board } = this.#ports.session;
    const element = board?.elementOf(id);
    if (board === undefined || !holdsWords(element)) return;
    this.#id = id;
    this.#isNew = isNew;
    this.field.open(element, board);
    this.#ports.hideWords(id);
    this.#begin(id);
  }

  leave(): void {
    const id = this.#id;
    if (id === undefined) return;
    this.#ports.session.drop();
    this.#close();
    this.#clear(this.#ports.session.board?.elementOf(id));
  }

  look(camera: Camera): void {
    this.field.look(camera);
  }

  #begin(id: string): void {
    const { session } = this.#ports;
    session.start(this.#words(id), () => {
      this.#close();
    });
    session.move();
  }

  /** What the words make of their element: one that is nothing but words is as high as they are. */
  #words(id: string): BeginGesture {
    return (board) => {
      const element = board.elementOf(id);
      return holdsWords(element) ? () => ({ ...NOTHING_DONE, sets: this.#setOf(element, board) }) : undefined;
    };
  }

  #setOf(element: WordedElement, board: Board): Map<string, StoredProperties> {
    const [height, text] = [this.field.put(element, board), this.field.words];
    if (text === element.text) return new Map();
    return new Map([[element.id, { text, ...(element.kind === "text" && height !== element.size[1] && { size: [element.size[0], height] }) }]]);
  }

  #typed(): void {
    const id = this.#id;
    if (id === undefined) return;
    this.#ports.session.move();
    this.#stopWaiting();
    this.#stopWaiting = this.#ports.timers.after(IDLE_MS, () => {
      this.#ports.session.drop();
      this.#isNew = false;
      this.#begin(id);
    });
  }

  #close(): void {
    this.#id = undefined;
    this.#stopWaiting();
    this.#ports.hideWords();
    this.field.close();
  }

  /** Takes away an element that is nothing but words and has none. One that never had any was never there. */
  #clear(element: BoardElement | undefined): void {
    if (element?.kind !== "text" || element.text.trim() !== "") return;
    if (this.#isNew) this.#ports.unmake();
    else this.#ports.session.run([{ op: "delete", root: ELEMENTS, ids: [element.id], force: true }]);
  }
}
