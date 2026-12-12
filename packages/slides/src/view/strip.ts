import { make } from "../dom/make.js";
import type { Pictures } from "../draw/pictures.js";
import { SlideView } from "../draw/slide-view.js";
import type { PlacedSlide, SlideRun } from "../place/order.js";
import type { SlideFitting } from "./fit.js";
import { nameOf } from "./name.js";
import type { ShownDeck } from "./shown.js";

interface Thumb {
  item: HTMLElement;
  button: HTMLButtonElement;
  number: HTMLElement;
  box: HTMLElement;
  view: SlideView;
}

interface StripPorts {
  pictures: Pictures;
  fitting: SlideFitting;
  /** Called when a person picks a slide. */
  pick: (id: string) => void;
}

const headingOf = ({ title }: SlideRun): HTMLElement[] => (title === undefined ? [] : [make("li", { attributes: { class: "section" }, children: [make("h2", { children: [title] })] })]);

const isSameList = (held: HTMLCollection, wanted: readonly HTMLElement[]): boolean => held.length === wanted.length && wanted.every((one, at) => held[at] === one);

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
  #sections = "";
  #headings = new Map<string, HTMLElement[]>();

  constructor(ports: StripPorts) {
    this.#ports = ports;
    this.element.append(this.#list);
  }

  show(deck: ShownDeck, at: PlacedSlide | undefined): void {
    this.#drop(deck);
    this.#arrange(deck.runs);
    for (const placed of deck.slides) this.#draw(deck, { placed, thumb: this.#thumb(placed.id) });
    this.mark(at);
  }

  /** Marks the slide that a person is at, and brings it into view. */
  mark(at: PlacedSlide | undefined): void {
    const hadFocus = this.element.contains(document.activeElement);
    for (const [id, { button }] of this.#thumbs) markAs(button, id === at?.id);
    const current = this.#thumbs.get(at?.id ?? "");
    if (current === undefined) return;
    if (hadFocus) current.button.focus({ preventScroll: true });
    current.item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  #drop({ slides }: ShownDeck): void {
    const here = new Set(slides.map(({ id }) => id));
    for (const [id, { box }] of this.#thumbs) {
      if (here.has(id)) continue;
      this.#ports.fitting.drop(box);
      this.#thumbs.delete(id);
    }
  }

  #draw(deck: ShownDeck, { placed, thumb: { item, button, number, box, view } }: { placed: PlacedSlide; thumb: Thumb }): void {
    number.textContent = String(placed.number);
    item.classList.toggle("skipped", placed.isSkipped);
    button.setAttribute("aria-label", nameOf(deck, placed));
    view.draw({ ...deck.slide(placed.id), theme: deck.theme, pictures: this.#ports.pictures, isStill: true });
    this.#ports.fitting.fit(box);
  }

  #thumb(id: string): Thumb {
    return this.#thumbs.get(id) ?? this.#made(id);
  }

  #made(id: string): Thumb {
    const view = new SlideView();
    view.element.inert = true;
    const box = make("span", { attributes: { class: "thumb" }, children: [view.element] });
    const number = make("span", { attributes: { class: "number" } });
    const button = make("button", { attributes: { type: "button" }, children: [number, box] });
    button.addEventListener("click", () => {
      this.#ports.pick(id);
    });
    const thumb = { item: make("li", { children: [button] }), button, number, box, view };
    this.#thumbs.set(id, thumb);
    this.#ports.fitting.add(box, view);
    return thumb;
  }

  /** Puts everything in order, and touches nothing that is in order already. */
  #arrange(runs: readonly SlideRun[]): void {
    const titles = JSON.stringify(runs.filter(({ title }) => title !== undefined).map(({ id, title }) => [id, title]));
    if (titles !== this.#sections) this.#headings = new Map(runs.map((run) => [run.id, headingOf(run)]));
    this.#sections = titles;
    const items = runs.flatMap((run) => [...(this.#headings.get(run.id) ?? []), ...run.slides.map(({ id }) => this.#thumb(id).item)]);
    if (isSameList(this.#list.children, items)) return;
    const focused = document.activeElement;
    this.#list.replaceChildren(...items);
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}
