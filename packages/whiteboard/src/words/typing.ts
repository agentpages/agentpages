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
  camera: () => Camera;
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
  /** The element being typed in, and whether it was made to be typed in and has no words yet. */
  #editing: { id: string; isNew: boolean } | undefined;
  #stopWaiting = nothing;

  constructor(ports: TypingPorts) {
    this.#ports = ports;
    this.field = new WordsField({
      camera: ports.camera,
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
    if (board === undefined) return;
    const element = board.elementOf(id);
    if (!holdsWords(element)) return;
    this.#editing = { id, isNew };
    this.field.open(element);
    this.#ports.hideWords(id);
    this.#begin(id);
  }

  leave(): void {
    if (this.#editing === undefined) return;
    const { id, isNew } = this.#editing;
    this.#ports.session.drop();
    this.#close();
    this.#clear(this.#ports.session.board?.elementOf(id), isNew);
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
    if (this.#editing === undefined) return;
    const { id } = this.#editing;
    this.#ports.session.move();
    this.#stopWaiting();
    this.#stopWaiting = this.#ports.timers.after(IDLE_MS, () => {
      this.#ports.session.drop();
      this.#editing = { id, isNew: false };
      this.#begin(id);
    });
  }

  #close(): void {
    this.#editing = undefined;
    this.#stopWaiting();
    this.#ports.hideWords();
    this.field.close();
  }

  /** Takes away an element that is nothing but words and has none. One that never had any was never there. */
  #clear(element: BoardElement | undefined, isNew: boolean): void {
    if (element?.kind !== "text" || element.text.trim() !== "") return;
    if (isNew) this.#ports.unmake();
    else this.#ports.session.run([{ op: "delete", root: ELEMENTS, ids: [element.id], force: true }]);
  }
}
