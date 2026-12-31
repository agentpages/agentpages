import type { ElementAttributes } from "@agentpages/deck";
import { type Crop, make } from "@agentpages/parts";
import type { Draw } from "./source.js";

const shareOf = (part: string | undefined): number => (part === undefined ? 0 : Number(part.slice(0, -1)) / 100);

export const cropOf = (attributes: ElementAttributes): Crop | undefined => {
  const crop = {
    top: shareOf(attributes["crop-top"]),
    right: shareOf(attributes["crop-right"]),
    bottom: shareOf(attributes["crop-bottom"]),
    left: shareOf(attributes["crop-left"]),
  };
  return Object.values(crop).some((share) => share > 0) ? crop : undefined;
};

const KEPT: ReadonlySet<string> = new Set(["src", "poster", "data-picture"]);

/** An element that was drawn before, without anything that was said of it but what it shows. */
const cleared = <E extends HTMLElement>(element: E): E => {
  for (const name of element.getAttributeNames()) if (!KEPT.has(name)) element.removeAttribute(name);
  return element;
};

/** Sets an attribute to the address of a file, unless it has that. */
const show = async (element: HTMLElement, { name, address }: { name: "src" | "poster"; address: Promise<string | undefined> | undefined }): Promise<void> => {
  const found = await address;
  if (found === undefined) element.removeAttribute(name);
  else if (element.getAttribute(name) !== found) element.setAttribute(name, found);
};

/** Says of a picture how it is: `late` until it is there, then `shown`, or `lost` when it cannot be. Its words are seen only then. */
const newPicture = (): HTMLImageElement => {
  const picture = make("img", { attributes: { "data-picture": "late" } });
  picture.addEventListener("load", () => {
    picture.dataset.picture = "shown";
  });
  picture.addEventListener("error", () => {
    picture.dataset.picture = "lost";
  });
  return picture;
};

const showPicture = async (picture: HTMLImageElement, address: Promise<string | undefined> | undefined): Promise<void> => {
  await show(picture, { name: "src", address });
  if (!picture.hasAttribute("src")) picture.dataset.picture = "lost";
};

export const drawPicture: Draw = ({ id, attributes }, { before, pictures }) => {
  const last = before.get(id);
  const picture = last instanceof HTMLImageElement ? cleared(last) : newPicture();
  picture.alt = attributes.alt ?? "";
  void showPicture(picture, attributes.file === undefined ? undefined : pictures.address(attributes.file, cropOf(attributes)));
  return picture;
};

/** How a video plays: never in the strip, and by its own buttons unless it starts by itself. */
const playOf = ({ sound = false, loop = false, start }: ElementAttributes, isStill: boolean): Partial<HTMLVideoElement> => {
  const isAuto = start === "auto";
  return { muted: isStill || !sound, loop, playsInline: true, preload: "metadata", autoplay: !isStill && isAuto, controls: !isStill && !isAuto };
};

export const drawVideo: Draw = ({ id, attributes }, { before, pictures, isStill }) => {
  const { file, poster, alt } = attributes;
  const last = before.get(id);
  const video = Object.assign(last instanceof HTMLVideoElement ? cleared(last) : make("video"), playOf(attributes, isStill));
  if (alt !== undefined) video.setAttribute("aria-label", alt);
  void show(video, { name: "src", address: file === undefined ? undefined : pictures.address(file) });
  void show(video, { name: "poster", address: poster === undefined ? undefined : pictures.address(poster) });
  return video;
};
