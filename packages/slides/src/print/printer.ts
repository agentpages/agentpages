import { MAX_INSPECTED, type Printout, type ViewPrintParams } from "@agentpages/protocol";
import { make, makeSvg } from "../dom/make.js";
import { SlideView } from "../draw/slide-view.js";
import { wordsOf } from "../draw/words.js";
import type { StillDeck, StillSlide } from "../still/held.js";
import { drawStill, showAt, type StillSource } from "../still/still.js";
import { lossesOf } from "./losses.js";
import { pose } from "./poster.js";

const notesOf = ({ number, notes }: StillSlide): HTMLElement =>
  make("aside", { children: [make("h2", { children: [`Notes to slide ${String(number)}`] }), ...notes.map((words) => make("p", { children: wordsOf(words) }))] });

/** Puts the styles of a slide into a drawing too: those of a drawing are all that a browser keeps of a shadow in an archive. */
const keepStyles = ({ element: { shadowRoot } }: SlideView): void => {
  const styles = [...(shadowRoot?.querySelectorAll("style") ?? [])].map(({ textContent }) => makeSvg("style", { children: [textContent] }));
  shadowRoot?.append(makeSvg("svg", { attributes: { width: 0, height: 0 }, children: styles }));
};

/** Lays the slides of a deck out for a file: each on a sheet of its own size, one under the other, in place of all else. */
export class Printer {
  readonly element: HTMLElement = Object.assign(make("div", { attributes: { class: "sheets" } }), { hidden: true });
  readonly #from: StillSource;

  constructor(from: StillSource) {
    this.#from = from;
  }

  /** Waits until there is a deck. */
  async print(asked: ViewPrintParams): Promise<Printout> {
    const deck = await this.#from.holder.deck;
    const { seq, slides, canvas } = deck;
    const { part } = asked;
    const sheets = slides.filter(({ id, isSkipped }) => (part === undefined ? !isSkipped : id === part));
    const left = part === undefined ? slides.filter(({ isSkipped }) => isSkipped) : [];
    this.#open(deck, sheets);
    await sheets.reduce<Promise<void>>(async (before, slide) => {
      await before;
      await this.#lay(deck, slide);
      if (asked.as === "pdf" && asked.notes === true && slide.notes.length > 0) this.element.append(notesOf(slide));
    }, Promise.resolve());
    return { seq, parts: slides.map(({ id }) => id).slice(0, MAX_INSPECTED), sheets: sheets.map(({ id }) => id), sheet: canvas, losses: lossesOf(asked, { sheets, left }) };
  }

  /** A browser prints only the destinations that links of the page itself name, and those of a slide are in its shadow. */
  #open({ canvas }: StillDeck, sheets: readonly StillSlide[]): void {
    const { element } = this;
    showAt(element, canvas);
    element.replaceChildren(make("style", { children: [`@page { size: ${String(canvas.width)}px ${String(canvas.height)}px; margin: 0; }`] }), make("nav", { attributes: { "aria-hidden": "true" }, children: sheets.map(({ id }) => make("a", { attributes: { href: `#${id}` } })) }));
  }

  /** A link in the deck leads to a slide by its id, which the sheet has. */
  async #lay({ theme, canvas }: StillDeck, slide: StillSlide): Promise<void> {
    const view = new SlideView();
    this.element.append(make("div", { attributes: { class: "sheet", id: slide.id }, children: [view.element] }));
    await drawStill(view, { ...slide, theme, pictures: this.#from.pictures });
    await Promise.all([...view.section.querySelectorAll("video")].map(pose));
    view.fit(canvas);
    keepStyles(view);
  }
}
