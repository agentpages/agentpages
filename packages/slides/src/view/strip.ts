import { make } from "../dom/make.js";
import type { Pictures } from "../draw/pictures.js";
import type { Where } from "../place/moves.js";
import type { PlacedSlide } from "../place/order.js";
import { type BoxedSlide, slideIn } from "./fit.js";
import { nameOf } from "./name.js";
import type { ShownDeck } from "./shown.js";

interface Thumb {
  item: HTMLElement;
  button: HTMLButtonElement;
  number: HTMLElement;
  slide: BoxedSlide;
  /** The slide that it shows. */
  placed: PlacedSlide;
  deck: ShownDeck;
}

/** The title of a section, and what it is said in. */
interface Heading {
  item: HTMLElement;
  words: HTMLElement;
}

interface StripPorts {
  pictures: Pictures;
  /** Called when a person picks a slide of a deck. */
  pick: (deck: ShownDeck, at: PlacedSlide) => void;
}

const isSameList = (held: HTMLCollection, wanted: readonly HTMLElement[]): boolean => held.length === wanted.length && wanted.every((one, at) => held[at] === one);

const isMarked = (button: HTMLButtonElement): boolean => button.hasAttribute("aria-current");

/** The button of the slide that a person is at is the one that Tab leads to. */
const markAs = (button: HTMLButtonElement, isCurrent: boolean): void => {
  button.tabIndex = isCurrent ? 0 : -1;
  if (isCurrent) button.setAttribute("aria-current", "true");
  else button.removeAttribute("aria-current");
};

/** The slides of a deck in order, each small, under the titles of their sections. */
export class Strip {
  readonly element: HTMLElement = make("nav", { attributes: { "aria-label": "Slides", class: "strip" } });
  readonly #list = make("ol");
  readonly #ports: StripPorts;
  readonly #thumbs = new Map<string, Thumb>();
  readonly #headings = new Map<string, Heading>();

  constructor(ports: StripPorts) {
    this.#ports = ports;
    this.element.append(this.#list);
  }

  show(deck: ShownDeck): void {
    this.#drop(deck);
    this.#arrange(
      deck.runs.flatMap(({ id, title, slides }) => [...(title === undefined ? [] : [this.#heading(id, title)]), ...slides.map((placed) => this.#draw(deck, placed))]),
    );
  }

  /** Marks the slide that a person is at. One that was not marked yet is brought into view, with the focus if the strip has it. */
  mark(at: Where | undefined): void {
    const hadFocus = this.element.contains(document.activeElement);
    for (const { item, button, placed } of this.#thumbs.values()) {
      const isNew = placed === at && !isMarked(button);
      markAs(button, placed === at);
      if (isNew && hadFocus) button.focus();
      if (isNew) item.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  #drop({ slides }: ShownDeck): void {
    const here = new Set(slides.map(({ id }) => id));
    for (const [id, { slide }] of this.#thumbs) {
      if (here.has(id)) continue;
      slide.stop();
      this.#thumbs.delete(id);
    }
  }

  #draw(deck: ShownDeck, placed: PlacedSlide): HTMLElement {
    const thumb = this.#thumbs.get(placed.id) ?? this.#made(deck, placed);
    Object.assign(thumb, { deck, placed });
    const { item, button, number, slide } = thumb;
    number.textContent = String(placed.number);
    item.classList.toggle("skipped", placed.isSkipped);
    button.setAttribute("aria-label", nameOf(deck, placed));
    slide.draw({ ...deck.slide(placed.id), theme: deck.theme, pictures: this.#ports.pictures, isStill: true });
    return item;
  }

  #made(deck: ShownDeck, placed: PlacedSlide): Thumb {
    const box = make("span", { attributes: { class: "thumb", inert: "" } });
    const number = make("span", { attributes: { class: "number" } });
    const button = make("button", { attributes: { type: "button" }, children: [number, box] });
    const thumb: Thumb = { item: make("li", { attributes: { "data-slide": placed.id }, children: [button] }), button, number, slide: slideIn(box), placed, deck };
    button.addEventListener("click", () => {
      this.#ports.pick(thumb.deck, thumb.placed);
    });
    this.#thumbs.set(placed.id, thumb);
    return thumb;
  }

  #heading(id: string, title: string): HTMLElement {
    const { item, words } = this.#headings.get(id) ?? this.#madeHeading(id);
    words.textContent = title;
    return item;
  }

  #madeHeading(id: string): Heading {
    const words = make("h2");
    const heading = { item: make("li", { attributes: { class: "section", "data-section": id }, children: [words] }), words };
    this.#headings.set(id, heading);
    return heading;
  }

  /** Puts everything in order, and touches nothing that is in order already. What has the focus keeps it. */
  #arrange(items: readonly HTMLElement[]): void {
    if (isSameList(this.#list.children, items)) return;
    const focused = [...this.#thumbs.values()].find(({ button }) => button === document.activeElement);
    this.#list.replaceChildren(...items);
    focused?.button.focus();
  }
}
