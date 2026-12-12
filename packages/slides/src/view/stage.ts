import { make } from "../dom/make.js";
import type { Pictures } from "../draw/pictures.js";
import { SlideView } from "../draw/slide-view.js";
import type { Where } from "../place/moves.js";
import type { SlideFitting } from "./fit.js";
import { nameOf } from "./name.js";
import type { ShownDeck } from "./shown.js";

export interface StagePorts {
  pictures: Pictures;
  fitting: SlideFitting;
  /** Opens a link of a slide. */
  openLink: (address: string) => void;
}

const linkAt = (event: Event): string | null | undefined => event.composedPath().find((one) => one instanceof HTMLAnchorElement)?.getAttribute("href");

/** Whether a click is for what it is on, as a link or a video has its own. */
const isTaken = (event: Event): boolean => event.composedPath().some((one) => one instanceof HTMLAnchorElement || (one instanceof HTMLVideoElement && one.controls));

/** The slide that a person is at, as large as there is room for. */
export class Stage {
  readonly element: HTMLElement;
  readonly #ports: StagePorts;
  readonly #box: HTMLElement;
  readonly #note = make("p", { attributes: { class: "note" } });
  readonly #view = new SlideView();

  constructor(ports: StagePorts) {
    this.#ports = ports;
    this.#box = make("div", { attributes: { class: "box", role: "group", "aria-roledescription": "slide", tabindex: -1 }, children: [this.#view.element] });
    this.element = make("div", { attributes: { class: "stage" }, children: [this.#box, this.#note] });
    ports.fitting.add(this.#box, this.#view);
    this.element.addEventListener("click", (event) => {
      const address = linkAt(event);
      if (address === undefined || address === null) return;
      event.preventDefault();
      ports.openLink(address);
    });
  }

  /** Calls back for a click on the stage that nothing on the slide takes. */
  onClick(clicked: () => void): void {
    this.element.addEventListener("click", (event) => {
      if (!isTaken(event)) clicked();
    });
  }

  /** Takes the keys, so that they work before a person clicks anything. */
  focus(): void {
    this.#box.focus({ preventScroll: true });
  }

  show(deck: ShownDeck, at: Where | undefined): void {
    const isSlide = at !== undefined && at !== "end";
    this.#box.hidden = !isSlide;
    this.#note.hidden = isSlide;
    this.#note.textContent = at === "end" ? "End of the show. Go on to leave it." : "No slides yet. Ask your agent to write some.";
    if (!isSlide) return;
    this.#box.setAttribute("aria-label", nameOf(deck, at));
    this.#view.draw({ ...deck.slide(at.id), theme: deck.theme, pictures: this.#ports.pictures, isStill: false });
    this.#ports.fitting.fit(this.#box);
  }
}
