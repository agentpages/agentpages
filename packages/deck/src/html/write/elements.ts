import type { SlideElement } from "../../elements/elements.js";
import type { Style } from "../../properties/styles.js";
import type { Theme } from "../../theme/theme.js";
import type { ElementContent } from "../content.js";
import { attributesText } from "./attributes.js";
import { TAG_OF_KIND } from "./css.js";
import { classNames, innerHtml } from "./inner.js";
import { themedKindOf } from "./kinds.js";
import { lookOfElement, placesOf } from "./place.js";
import { type Attributes, element, opening, styleText } from "./tags.js";

/** What some slides are written with: the looks they share, and what their elements hold. */
export interface HtmlSource {
  theme: Theme;
  contents: ReadonlyMap<string, ElementContent>;
}

/** Where an element is written. */
interface Spot {
  depth: number;
  /** Whether each space counts here, so that none may be added. */
  isPre: boolean;
  /** What to say of its place beside its look. */
  place: Style;
}

/** Whether a tag has no end, for nothing is ever in it. */
const isEmpty = ({ kind }: SlideElement): boolean => kind === "picture" || kind === "line" || kind === "frame";

/** Writes elements as HTML that reads as the same elements. */
export class Writer {
  readonly #source: HtmlSource;

  constructor(source: HtmlSource) {
    this.#source = source;
  }

  elements(elements: readonly SlideElement[], { depth, isPre }: Omit<Spot, "place">): string {
    const places = placesOf(this.#source.theme, elements);
    const written = elements.map((one, at) => this.#element(one, { depth, isPre, place: places[at] ?? {} }));
    const pad = "  ".repeat(depth);
    return isPre ? written.join("") : written.map((html) => `\n${pad}${html}`).join("");
  }

  #element(one: SlideElement, spot: Spot): string {
    const { theme, contents } = this.#source;
    const attributes: Attributes = { id: one.id, class: classNames(theme, one.classes), ...attributesText(one), style: styleText({ ...spot.place, ...one.style }) };
    const content = contents.get(one.id);
    if (content !== undefined && "svg" in content) return content.svg.replace("<svg", opening("svg", attributes).slice(0, -1));
    const themed = themedKindOf(one);
    const tag = themed === undefined ? "div" : TAG_OF_KIND[themed];
    return isEmpty(one) ? opening(tag, attributes) : element(tag, { attributes, inner: this.#inner(one, { content, spot }) });
  }

  #inner(one: SlideElement, { content, spot: { depth, isPre: isPreOutside } }: { content: Exclude<ElementContent, { svg: string }> | undefined; spot: Spot }): string {
    const { theme } = this.#source;
    const look = lookOfElement(theme, one);
    const isPre = look["white-space"]?.startsWith("pre") ?? isPreOutside;
    if (content !== undefined) return innerHtml(content, { theme, one, look, depth, isPre });
    const inner = this.elements(one.children, { depth: depth + 1, isPre });
    return inner === "" || isPre ? inner : `${inner}\n${"  ".repeat(depth)}`;
  }
}
