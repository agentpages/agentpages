import type { BoardElement, BoardShape, BoardSticky, BoardText } from "@agentpages/board";
import { make } from "@agentpages/parts";
import type { Camera } from "../canvas/camera.js";
import { type RoomyWords, fitWords } from "../draw/fit.js";
import { lookOf } from "../draw/kinds.js";
import { wordsOf } from "../draw/words.js";

/** An element that a person types in. */
export type WordedElement = BoardSticky | BoardShape | BoardText;

export const holdsWords = (element: BoardElement | undefined): element is WordedElement => element !== undefined && ["sticky", "shape", "text"].includes(element.kind);

/** Nothing to see, so that a last line without words is as high as another. */
const LAST_LINE = "\u200B";

const px = (value: number): string => `${String(value)}px`;

export interface FieldPorts {
  typed: () => void;
  /** Called when the person types no more: they pressed Escape, or went elsewhere. */
  left: () => void;
}

/** A field for the plain words of an element, over it and in the same letters. What a browser wraps and measures is a hidden copy of them. */
export class WordsField {
  readonly element: HTMLElement;
  readonly #field = make("textarea", { attributes: { class: "field", "aria-label": "Words", rows: "1" } });
  #copy: HTMLElement = make("p");
  /** Where the element is on the board, and the board under the view. */
  #at: readonly [number, number] = [0, 0];
  #camera: Camera = { x: 0, y: 0, scale: 1 };

  constructor({ typed, left }: FieldPorts) {
    this.element = make("div", { attributes: { class: "typing", hidden: "" }, children: [this.#copy, this.#field] });
    this.#field.addEventListener("input", typed);
    this.#field.addEventListener("blur", left);
    this.#field.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape" && !event.isComposing) left();
    });
    for (const type of ["pointerdown", "dblclick"]) {
      this.element.addEventListener(type, (event) => {
        event.stopPropagation();
      });
    }
  }

  get words(): string {
    return this.#field.value;
  }

  /** Shows the field with the words of an element, all of them selected. */
  open(element: WordedElement): void {
    this.#field.value = element.text;
    this.element.hidden = false;
    this.put(element);
    this.#field.focus({ preventScroll: true });
    this.#field.select();
  }

  close(): void {
    this.element.hidden = true;
  }

  /** Puts the field over an element. Returns how high the words in it are. */
  put(element: WordedElement): number {
    const { at, size: [width, height], kind } = element;
    this.#at = at;
    this.look(this.#camera);
    this.element.className = `typing ${kind}`;
    Object.assign(this.element.dataset, lookOf(element));
    Object.assign(this.element.style, { width: px(width), height: px(height) });
    return this.#fit(wordsOf({ ...element, text: `${this.words}${LAST_LINE}` }), kind !== "text");
  }

  look(camera: Camera): void {
    const { x, y, scale } = camera;
    const [left, top] = this.#at;
    this.#camera = camera;
    this.element.style.transform = `translate(${px((left - x) * scale)}, ${px((top - y) * scale)}) scale(${String(scale)})`;
  }

  #fit(roomy: RoomyWords, isBoxed: boolean): number {
    const { words } = roomy;
    this.#copy.replaceWith(words);
    this.#copy = words;
    if (isBoxed) fitWords([roomy]);
    const { width, fontSize } = words.style;
    Object.assign(this.#field.style, { width, fontSize, height: px(words.offsetHeight) });
    this.#field.dataset.align = words.dataset.align;
    return words.offsetHeight;
  }
}
