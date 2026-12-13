import { make } from "../dom/make.js";
import type { SlideView } from "../draw/slide-view.js";
import type { Pictures } from "../draw/pictures.js";
import type { Where } from "../place/moves.js";
import { type BoxedSlide, slideIn } from "./fit.js";
import { nameOf } from "./name.js";
import type { ShownDeck } from "./shown.js";

export interface StagePorts {
  pictures: Pictures;
  /** Opens a link of a slide. */
  openLink: (address: string) => unknown;
}

const anchorAt = (event: Event): HTMLAnchorElement | undefined => event.composedPath().find((one) => one instanceof HTMLAnchorElement);

/** The address of the link that something happened on, if there is one. */
export const linkAt = (event: Event): string | undefined => anchorAt(event)?.getAttribute("href") ?? undefined;

/** Whether a click is for what it is on, as a link or a video has its own. */
const isTaken = (event: Event): boolean => event.composedPath().some((one) => one instanceof HTMLAnchorElement || (one instanceof HTMLVideoElement && one.controls));

/** The slide that a person is at, as large as there is room for. */
export class Stage {
  readonly element: HTMLElement;
  readonly #ports: StagePorts;
  readonly #box: HTMLElement;
  readonly #note = make("p", { attributes: { class: "note" } });
  readonly #slide: BoxedSlide;
  /** Whether what is on the slide is held, and not used: no link opens by a click and no video plays. */
  isHeld = false;

  constructor(ports: StagePorts) {
    this.#ports = ports;
    this.#box = make("div", { attributes: { class: "box", role: "group", "aria-roledescription": "slide", tabindex: -1 } });
    this.element = make("div", { attributes: { class: "stage" }, children: [this.#box, this.#note] });
    this.#slide = slideIn(this.#box);
    this.element.addEventListener("click", (event) => {
      const address = linkAt(event);
      if (address === undefined) return;
      event.preventDefault();
      if (!this.isHeld) this.openLink(address);
    });
  }

  /** What the slide is in, and takes the keys. */
  get box(): HTMLElement {
    return this.#box;
  }

  get view(): SlideView {
    return this.#slide.view;
  }

  openLink(address: string): void {
    this.#ports.openLink(address);
  }

  /** Calls back for a click on the stage that nothing on the slide takes. */
  onClick(clicked: () => void): void {
    this.element.addEventListener("click", (event) => {
      if (!isTaken(event)) clicked();
    });
  }

  /** Takes the keys, so that they work before a person clicks anything. */
  focus(): void {
    this.#box.focus();
  }

  show(deck: ShownDeck, at: Where | undefined): void {
    const isSlide = at !== undefined && at !== "end";
    this.#box.hidden = !isSlide;
    this.#note.hidden = isSlide;
    this.#note.textContent = at === "end" ? "End of the show. Go on to leave it." : "No slides yet. Ask your agent to write some.";
    if (!isSlide) return;
    this.#box.setAttribute("aria-label", nameOf(deck, at));
    this.#slide.draw({ ...deck.slide(at.id), theme: deck.theme, pictures: this.#ports.pictures, isStill: this.isHeld });
  }
}
