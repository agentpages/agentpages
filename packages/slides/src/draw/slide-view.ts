import { type Slide, themeCss } from "@agentpages/deck";
import { type Area, make, makeSvg, type Point } from "@agentpages/parts";
import { BASE_CSS } from "./base-css.js";
import { classesOf } from "./blocks.js";
import { drawElements } from "./elements.js";
import type { Drawing, Late, SlideLayout, Source } from "./source.js";
import { dress } from "./style.js";

/** The size of a slide in px. */
export interface Canvas {
  width: number;
  height: number;
}

/** A slide, and what it is drawn from. */
export interface SlideSource extends Source {
  slide: Slide;
}

const isSame = (one: SlideSource | undefined, other: SlideSource): boolean => one?.slide === other.slide && one.contents === other.contents && one.theme === other.theme && one.isStill === other.isStill;

/** Shows a slide at its full size, apart from all that is around it: no style gets in or out. */
export class SlideView {
  readonly element: HTMLElement = make("div", { attributes: { class: "slide" } });
  readonly #root = this.element.attachShadow({ mode: "open" });
  readonly #sheet = make("style");
  #section = make("section");
  #drawn: Drawing["drawn"] = new Map();
  #late: Late[] = [];
  #last: SlideSource | undefined;
  #settled = (): void => {};

  constructor() {
    this.#root.append(this.#sheet, this.#section);
    this.#root.addEventListener("load", () => {
      this.settle();
    }, true);
  }

  /** What the slide is drawn in. */
  get section(): HTMLElement {
    return this.#section;
  }

  /** What is painted of the slide at a spot of the window, the upper first. Nothing at one that is off the slide. */
  paintedAt({ x, y }: Point): Element[] {
    return this.#root.elementsFromPoint(x, y).filter((element) => this.#section.contains(element));
  }

  /** Draws a slide, unless it is drawn already. `fit` draws the rest of it. */
  draw(source: SlideSource): void {
    if (isSame(this.#last, source)) return;
    this.#last = source;
    const drawing: Drawing = { ...source, before: this.#drawn, drawn: new Map(), late: [], elements: (elements) => drawElements(elements, drawing) };
    const { classes, style, attributes, elements } = source.slide;
    const section = dress(make("section", { attributes: { class: classesOf(source.theme, classes), lang: attributes.lang, dir: attributes.dir }, children: drawing.elements(elements) }), style);
    const css = `${BASE_CSS}${themeCss(source.theme, ":host")}`;
    if (this.#sheet.textContent !== css) this.#sheet.textContent = css;
    this.#section.replaceWith(section);
    [this.#section, this.#drawn, this.#late] = [section, drawing.drawn, drawing.late];
  }

  /** Every drawn element of the slide, by id. */
  get elements(): ReadonlyMap<string, HTMLElement | SVGElement> {
    return this.#drawn;
  }

  /** Makes the slide as large as a box lets it be, and draws what goes by that. */
  fit({ width, height }: Canvas): void {
    const { element } = this;
    element.style.setProperty("--scale", String(Math.min(width / element.offsetWidth, height / element.offsetHeight)));
    this.settle();
  }

  /** What an element is drawn as. Undefined when the slide has none with the id. */
  drawn(id: string): HTMLElement | SVGElement | undefined {
    return this.#drawn.get(id);
  }

  /** Puts the styles of the slide into a drawing too: those of a drawing are all that a browser keeps of a shadow in an archive. */
  keepStyles(): void {
    this.#root.append(makeSvg("svg", { attributes: { width: 0, height: 0 }, children: [makeSvg("style", { children: [this.#sheet.textContent] })] }));
  }

  /** Draws what goes by the layout of the slide, once it has one. */
  settle(): void {
    if (this.#section.getBoundingClientRect().width === 0) return;
    const layout = this.layout();
    for (const draw of this.#late) draw(layout);
    this.#settled();
  }

  /** Calls back each time that the slide may be laid out anew. */
  onSettled(settled: () => void): void {
    this.#settled = settled;
  }

  /** Adds rules to those of every slide that this shows. */
  addStyle(css: string): void {
    this.#root.append(make("style", { children: [css] }));
  }

  /** Where things are on the slide now. */
  layout(): SlideLayout {
    const slide = this.#section.getBoundingClientRect();
    const scale = slide.width / this.#section.offsetWidth;
    const areaOf = (element: Element): Area => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { left: (left - slide.left) / scale, top: (top - slide.top) / scale, width: width / scale, height: height / scale };
    };
    return {
      scale,
      areaOf,
      origin: { x: slide.left, y: slide.top },
      border: { x: this.#section.clientLeft, y: this.#section.clientTop },
      boxOf: (id) => {
        const element = this.#drawn.get(id);
        return element && areaOf(element);
      },
    };
  }
}
