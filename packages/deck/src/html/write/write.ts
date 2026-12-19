import type { SlideElement } from "../../elements/elements.js";
import type { Theme } from "../../theme/theme.js";
import type { HtmlSlide } from "../share/store.js";
import { notesHtml } from "./content.js";
import { themeCss } from "./css.js";
import { type HtmlSource, Writer } from "./elements.js";
import { classNames } from "./inner.js";
import { lookOfSlide } from "./place.js";
import { element, styleText } from "./tags.js";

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
export const writeTheme = (theme: Theme): string => element("style", { inner: `\n${themeCss(theme, ":root")}\n` });
