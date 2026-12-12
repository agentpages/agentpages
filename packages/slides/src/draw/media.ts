import type { ElementAttributes } from "@agentpages/deck";
import { make } from "../dom/make.js";
import type { Crop } from "./crop.js";
import type { Draw } from "./source.js";

const shareOf = (part: string | undefined): number => Number.parseFloat(part ?? "0") / 100;

const cropOf = (attributes: ElementAttributes): Crop | undefined => {
  const crop = {
    top: shareOf(attributes["crop-top"]),
    right: shareOf(attributes["crop-right"]),
    bottom: shareOf(attributes["crop-bottom"]),
    left: shareOf(attributes["crop-left"]),
  };
  return Object.values(crop).some((share) => share > 0) ? crop : undefined;
};

/** An element that was drawn before, without anything that was said of it but what it shows. */
const cleared = <E extends HTMLElement>(element: E): E => {
  for (const name of element.getAttributeNames()) if (name !== "src" && name !== "poster") element.removeAttribute(name);
  return element;
};

/** Sets an attribute to the address of a file, unless it has that. */
const show = async (element: HTMLElement, { name, address }: { name: "src" | "poster"; address: Promise<string | undefined> | undefined }): Promise<void> => {
  const found = await address;
  if (found === undefined) element.removeAttribute(name);
  else if (element.getAttribute(name) !== found) element.setAttribute(name, found);
};

export const drawPicture: Draw = ({ id, attributes }, { before, pictures }) => {
  const last = before.get(id);
  const picture = last instanceof HTMLImageElement ? cleared(last) : make("img");
  picture.alt = attributes.alt ?? "";
  void show(picture, { name: "src", address: attributes.file === undefined ? undefined : pictures.address(attributes.file, cropOf(attributes)) });
  return picture;
};

export const drawVideo: Draw = ({ id, attributes }, { before, pictures, isStill }) => {
  const { file, poster, alt, sound = false, loop = false, start } = attributes;
  const last = before.get(id);
  const video = last instanceof HTMLVideoElement ? cleared(last) : make("video");
  const isAuto = start === "auto";
  Object.assign(video, { muted: isStill || !sound, loop, playsInline: true, preload: "metadata", autoplay: !isStill && isAuto, controls: !isStill && !isAuto });
  if (alt !== undefined) video.setAttribute("aria-label", alt);
  void show(video, { name: "src", address: file === undefined ? undefined : pictures.address(file) });
  void show(video, { name: "poster", address: poster === undefined ? undefined : pictures.address(poster) });
  return video;
};
