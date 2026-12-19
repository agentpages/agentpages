import type { Files } from "@agentpages/client";
import type { ElementContent, HtmlSlide, Theme } from "@agentpages/deck";
import { type LaidOutSlide, type PowerPointFile, type PptxNotice, writePptx } from "@agentpages/pptx";
import { SlideView } from "../draw/slide-view.js";
import { elementsOf } from "./elements.js";
import { StillImages } from "./images.js";
import { background } from "./paint.js";
import { slideStyles } from "./styles.js";
import { Palette } from "./theme.js";

/** A slide of a deck to write, by its id. */
export interface PptxSlideRef {
  id: string;
  isSkipped?: boolean;
}

/** A snapshot of the slides in viewer order, what each holds, and the files they refer to. */
export interface PptxDeck<S extends PptxSlideRef = PptxSlideRef> {
  canvas: { width: number; height: number };
  theme: Theme;
  slides: readonly S[];
  slide: (one: S) => { slide: HtmlSlide["slide"]; contents: ReadonlyMap<string, ElementContent>; notes?: HtmlSlide["notes"] };
  files?: Pick<Files, "get">;
}

interface ExportContext<S extends PptxSlideRef> {
  deck: PptxDeck<S>;
  images: StillImages;
  notices: PptxNotice[];
  palette: Palette;
}

const measure = async <S extends PptxSlideRef>(one: S, { deck, images, notices, palette }: ExportContext<S>): Promise<LaidOutSlide> => {
  const { id, isSkipped } = one;
  const { theme, canvas } = deck;
  const { slide, contents, notes } = deck.slide(one);
  const view = new SlideView();
  const { element } = view;
  element.style.cssText = `position:fixed;inset:0 auto auto 0;transform:none;contain:strict;pointer-events:none;opacity:0;width:${String(canvas.width)}px;height:${String(canvas.height)}px`;
  document.body.append(element);
  try {
    view.draw({ slide, contents, theme, pictures: images.pictures, isStill: true });
    await images.ready(view.section);
    await document.fonts.ready;
    const css = getComputedStyle(view.section);
    const losses = [...palette.extra, ...slideStyles(css)];
    if (css.transform !== "none") view.section.style.transform = "none";
    view.fit(canvas);
    view.elements.forEach((node) => {
      if (getComputedStyle(node).transform !== "none") node.style.transform = "rotate(0deg)";
    });
    if (notes?.some((words) => words.some((word) => Object.keys(word).length > 1)) === true) losses.push("Speaker notes kept as plain text");
    const fill = background(css, { palette, losses });
    const elements = await elementsOf(slide.elements, { ...view.layout(), slide: id, slideWidth: canvas.width, nodes: view.elements, theme, contents, images, notices, palette });
    return {
      id, elements, skipped: isSkipped, transition: slide.attributes.transition, unsupported: losses, background: fill,
      notes: notes?.map((words) => words.map(({ text }) => text).join("")).join("\n"),
    };
  } finally {
    element.remove();
  }
};

/** Draws a snapshot at its canvas size and writes an editable PowerPoint presentation. */
export const pptxOf = async <S extends PptxSlideRef>(deck: PptxDeck<S>): Promise<PowerPointFile> => {
  const images = new StillImages(deck.files);
  const notices: PptxNotice[] = [];
  const palette = new Palette(deck.theme);
  const slides: LaidOutSlide[] = [];
  try {
    await deck.slides.reduce(async (before, one) => {
      await before;
      slides.push(await measure(one, { deck, images, notices, palette }));
    }, Promise.resolve());
    const file = await writePptx({ ...deck.canvas, theme: palette.scheme, slides });
    return { bytes: file.bytes, notices: notices.concat(file.notices) };
  } finally {
    images.release();
  }
};
