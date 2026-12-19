import { make, type Pictures } from "@agentpages/parts";
import type { SlideSource, SlideView } from "../draw/slide-view.js";
import type { Holder, StillDeck } from "./held.js";

/** What slides are drawn from that stand still. */
export interface StillSource {
  pictures: Pictures;
  holder: Holder;
}

/** An element for slides that stand still, which is hidden until it has some. */
export const stillPlace = (name: string): HTMLElement => Object.assign(make("div", { attributes: { class: name } }), { hidden: true });

/** Shows an element that has slides of this size in it. */
export const showAt = (element: HTMLElement, { width, height }: StillDeck["canvas"]): void => {
  element.hidden = false;
  element.style.setProperty("--slide-width", String(width));
  element.style.setProperty("--slide-height", String(height));
};

/** Resolves once a picture can be drawn, or cannot be had. */
const loaded = (picture: HTMLImageElement): Promise<void> => picture.decode().catch(() => {});

/** Draws a slide with nothing that plays. Resolves once its pictures are there. */
export const drawStill = async (view: SlideView, { pictures, ...source }: Omit<SlideSource, "isStill">): Promise<void> => {
  let asked: Promise<unknown> = Promise.resolve();
  const address: Pictures["address"] = (file, crop) => {
    const found = pictures.address(file, crop);
    asked = Promise.all([asked, found]);
    return found;
  };
  view.draw({ ...source, pictures: { ...pictures, address }, isStill: true });
  await asked;
  await Promise.all([...view.section.querySelectorAll("img")].map(loaded));
};
