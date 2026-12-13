import type { Pictures } from "../draw/pictures.js";
import type { SlideSource, SlideView } from "../draw/slide-view.js";
import type { Holder, StillDeck } from "./held.js";

/** What slides are drawn from that stand still. */
export interface StillSource {
  pictures: Pictures;
  holder: Holder;
}

/** Shows an element that has slides of this size in it. */
export const showAt = (element: HTMLElement, { width, height }: StillDeck["canvas"]): void => {
  element.hidden = false;
  element.style.setProperty("--slide-width", String(width));
  element.style.setProperty("--slide-height", String(height));
};

/** Resolves once a picture can be drawn, or cannot be had. */
const loaded = async (picture: HTMLImageElement): Promise<void> => {
  if (picture.hasAttribute("src")) await picture.decode().catch(() => {});
};

/** Draws a slide with nothing that plays. Resolves once its pictures are there. */
export const drawStill = async (view: SlideView, { pictures, ...source }: Omit<SlideSource, "isStill">): Promise<void> => {
  const asked: Promise<unknown>[] = [];
  const address: Pictures["address"] = (file, crop) => {
    const found = pictures.address(file, crop);
    asked.push(found);
    return found;
  };
  view.draw({ ...source, pictures: { address }, isStill: true });
  await Promise.all(asked);
  await Promise.all([...view.section.querySelectorAll("img")].map(loaded));
};
