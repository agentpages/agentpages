import { type Board, type BoardElement, type BoardLine, type BoardShape, type BoardSticky, type BoardText, lineEnds } from "@agentpages/board";
import { make } from "@agentpages/parts";
import type { BoardPoint } from "@agentpages/protocol";
import type { Camera } from "../canvas/camera.js";
import { fitWords } from "../draw/fit.js";
import { lookOf } from "../draw/kinds.js";
import { middleOfLine } from "../draw/line.js";
import { wordsOf } from "../draw/words.js";

/** An element that a person types in. */
export type WordedElement = BoardSticky | BoardShape | BoardText | BoardLine;

export const holdsWords = (element: BoardElement | undefined): element is WordedElement => element !== undefined && ["sticky", "shape", "text", "line"].includes(element.kind);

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
  #at: BoardPoint = { x: 0, y: 0 };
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
  open(element: WordedElement, board: Board): void {
    this.#field.value = element.text;
    this.element.hidden = false;
    this.put(element, board);
    this.#field.focus({ preventScroll: true });
    this.#field.select();
  }

  close(): void {
    this.element.hidden = true;
  }

  /** Puts the field over an element. Returns how high the words in it are. */
  put(element: WordedElement, board: Board): number {
    this.element.className = `typing ${element.kind}`;
    Object.assign(this.element.dataset, lookOf(element));
    return element.kind === "line" ? this.#putOnLine(element, board) : this.#putInBox(element);
  }

  /** The middle of a line has no size, and its words reach around it. */
  #putOnLine(line: BoardLine, board: Board): number {
    const ends = lineEnds(line, board);
    if (ends !== undefined) this.#place(middleOfLine(ends), [0, 0]);
    this.#copyWords(make("p", { children: [`${this.words}${LAST_LINE}`] }));
    const { offsetWidth, offsetHeight } = this.#copy;
    Object.assign(this.#field.style, { width: px(offsetWidth + 1), height: px(offsetHeight), fontSize: "" });
    return offsetHeight;
  }

  #putInBox(element: Exclude<WordedElement, BoardLine>): number {
    const { at: [x, y], size, kind } = element;
    this.#place({ x, y }, size);
    const roomy = wordsOf({ ...element, text: `${this.words}${LAST_LINE}` });
    this.#copyWords(roomy.words);
    if (kind !== "text") fitWords([roomy]);
    const { style: { width, fontSize }, offsetHeight } = this.#copy;
    Object.assign(this.#field.style, { width, fontSize, height: px(offsetHeight) });
    return offsetHeight;
  }

  #place(at: BoardPoint, [width, height]: readonly [number, number]): void {
    this.#at = at;
    this.look(this.#camera);
    Object.assign(this.element.style, { width: px(width), height: px(height) });
  }

  #copyWords(words: HTMLElement): void {
    this.#copy.replaceWith(words);
    this.#copy = words;
    this.#field.dataset.align = words.dataset.align ?? "center";
  }

  look(camera: Camera): void {
    const { x, y, scale } = camera;
    const { x: left, y: top } = this.#at;
    this.#camera = camera;
    this.element.style.transform = `translate(${px((left - x) * scale)}, ${px((top - y) * scale)}) scale(${String(scale)})`;
  }
}
