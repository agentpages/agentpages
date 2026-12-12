import type { SlideElement } from "../../elements/elements.js";
import type { Style } from "../../properties/styles.js";
import type { Theme } from "../../theme/theme.js";
import type { ElementContent, SlideWords } from "../content.js";
import type { HtmlSlide } from "../share/store.js";
import { attributesText, chartJson } from "./attributes.js";
import { itemsHtml, notesHtml, rowsHtml } from "./content.js";
import { TAG_OF_KIND, themeCss } from "./css.js";
import { escaped } from "./escape.js";
import { themedKindOf } from "./kinds.js";
import { lookOfElement, lookOfSlide, placesOf } from "./place.js";
import { type Attributes, element, opening, styleText } from "./tags.js";
import { wordsHtml } from "./words.js";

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

const classNames = ({ styles }: Theme, classes: readonly string[]): string | undefined => {
  const names = styles.filter(({ id }) => classes.includes(id)).map(({ name }) => name);
  return names.length === 0 ? undefined : names.join(" ");
};

const isBareLine = ([first, ...more]: readonly SlideWords[]): boolean => {
  if (first === undefined || more.length > 0) return false;
  return Object.keys(first).length === 1 && !first.text.includes("\n");
};

/** Writes elements as HTML that reads as the same elements. */
class Writer {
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

  #element(one: SlideElement, { depth, isPre, place }: Spot): string {
    const look = lookOfElement(this.#source.theme, one);
    const spot = { depth, isPre: look["white-space"]?.startsWith("pre") ?? isPre };
    const attributes: Attributes = { id: one.id, class: classNames(this.#source.theme, one.classes), ...attributesText(one), style: styleText({ ...place, ...one.style }) };
    const content = this.#source.contents.get(one.id);
    if (content !== undefined && "svg" in content) return content.svg.replace("<svg", opening("svg", attributes).slice(0, -1));
    const themed = themedKindOf(one);
    const tag = themed === undefined ? "div" : TAG_OF_KIND[themed];
    if (one.kind === "picture" || one.kind === "line" || one.kind === "frame") return opening(tag, attributes);
    const inner = content === undefined ? this.#children(one, spot) : this.#content(content, { ...spot, one, look });
    return element(tag, { attributes, inner });
  }

  #children({ children }: SlideElement, { depth, isPre }: Omit<Spot, "place">): string {
    const inner = this.elements(children, { depth: depth + 1, isPre });
    return inner === "" || isPre ? inner : `${inner}\n${"  ".repeat(depth)}`;
  }

  #content(content: Exclude<ElementContent, { svg: string }>, { depth, isPre, one, look }: Omit<Spot, "place"> & { one: SlideElement; look: Style }): string {
    if ("csv" in content) return `\n${escaped(`${chartJson(one.attributes)}\n\n${content.csv}`)}\n`;
    if ("items" in content) return itemsHtml(content.items, { depth: 0, isPre });
    if ("rows" in content) return rowsHtml(content.rows, { classText: (classes) => classNames(this.#source.theme, classes), isPre, pad: "  ".repeat(depth) });
    const words = wordsHtml(content.words, { isPre });
    if (one.attributes.tag === "pre" && words.startsWith("\n")) return `\n${words}`;
    const isFlex = look.display === "flex" || look.display === "grid";
    return (isFlex && !isBareLine(content.words)) || (words === "" && one.attributes.tag === undefined) ? this.#oneLine(words) : words;
  }

  /** Words that stand in a flex group as one, and an element that holds none and is still a text. */
  #oneLine(words: string): string {
    return words === "" ? "<br>" : element("span", { inner: words });
  }
}

/** A slide as HTML, without the looks that it shares with the deck. Reading it gives the same slide. */
export const writeSlide = ({ id, slide, notes }: HtmlSlide, source: HtmlSource): string => {
  const { transition, lang, dir } = slide.attributes;
  const isPre = lookOfSlide(source.theme, slide)["white-space"]?.startsWith("pre") ?? false;
  const inner = new Writer(source).elements(slide.elements, { depth: 1, isPre });
  const aside = notes.length === 0 ? "" : notesHtml(notes);
  const attributes = { id, class: classNames(source.theme, slide.classes), transition, lang, dir, style: styleText(slide.style) };
  return element("section", { attributes, inner: isPre ? `${inner}${aside}` : `${inner}${aside === "" ? "" : `\n  ${aside}`}\n` });
};

/** Elements of a slide as HTML, without the looks that they share with the deck. */
export const writeElements = (elements: readonly SlideElement[], source: HtmlSource): string => new Writer(source).elements(elements, { depth: 0, isPre: false }).trimStart();

/** The looks that a deck shares, as a `<style>`. */
export const writeTheme = (theme: Theme): string => element("style", { inner: `\n${themeCss(theme)}\n` });
