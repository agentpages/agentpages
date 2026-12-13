import { type Slide, themeCss } from "@agentpages/deck";
import { make, makeSvg } from "../dom/make.js";
import { BASE_CSS } from "./base-css.js";
import { classesOf } from "./blocks.js";
import { drawElements } from "./elements.js";
import type { SlideSpot } from "./path.js";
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

const isSame = (one: SlideSource | undefined, other: SlideSource): boolean => one?.slide === other.slide && one.contents === other.contents && one.theme === other.theme;

/** Shows a slide at its full size, apart from all that is around it: no style gets in or out. */
export class SlideView {
  readonly element: HTMLElement = make("div", { attributes: { class: "slide" } });
  readonly #root = this.element.attachShadow({ mode: "open" });
  readonly #sheet = make("style");
  #section = make("section");
  #drawn: Drawing["drawn"] = new Map();
  #late: Late[] = [];
  #last: SlideSource | undefined;

  constructor() {
    this.#root.append(this.#sheet, this.#section);
    this.#root.addEventListener("load", () => {
      this.#settle();
    }, true);
  }

  /** What the slide is drawn in. */
  get section(): HTMLElement {
    return this.#section;
  }

  /** What is painted of the slide at a spot of the window, the upper first. Nothing at one that is off the slide. */
  paintedAt({ x, y }: SlideSpot): Element[] {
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

  /** Makes the slide as large as a box lets it be, and draws what goes by that. */
  fit({ width, height }: Canvas): void {
    const { element } = this;
    element.style.setProperty("--scale", String(Math.min(width / element.offsetWidth, height / element.offsetHeight)));
    this.#settle();
  }

  /** Puts the styles of the slide into a drawing too: those of a drawing are all that a browser keeps of a shadow in an archive. */
  keepStyles(): void {
    this.#root.append(makeSvg("svg", { attributes: { width: 0, height: 0 }, children: [makeSvg("style", { children: [this.#sheet.textContent] })] }));
  }

  /** Draws what goes by the layout of the slide, once it has one. */
  #settle(): void {
    if (this.#section.getBoundingClientRect().width === 0) return;
    const layout = this.#layout();
    for (const draw of this.#late) draw(layout);
  }

  #layout(): SlideLayout {
    const slide = this.#section.getBoundingClientRect();
    const scale = slide.width / this.#section.offsetWidth;
    const spotOf = ({ left, top }: DOMRect): SlideSpot => ({ x: (left - slide.left) / scale, y: (top - slide.top) / scale });
    return {
      originOf: (element) => spotOf(element.getBoundingClientRect()),
      boxOf: (id) => {
        const box = this.#drawn.get(id)?.getBoundingClientRect();
        return box && { left: spotOf(box).x, top: spotOf(box).y, width: box.width / scale, height: box.height / scale };
      },
    };
  }
}
