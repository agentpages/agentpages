import { type LaidOutElement, writePptx } from "@agentpages/pptx";
import { sample } from "./pptx.ts";
import JSZip from "jszip";

export const all = (root: Document | Element, name: string): Element[] => [...root.getElementsByTagNameNS("*", name)];
export const one = (root: Document | Element, name: string): Element => {
  const first = all(root, name)[0];
  if (first === undefined) throw new Error(`Missing ${name}`);
  return first;
};
export const order = (node: Element): string => [...node.children].map((child) => child.localName).join(" ");
export const attr = (node: Element, name: string): string => {
  const value = node.getAttribute(name);
  if (value === null) throw new Error(`Missing ${name} on ${node.localName}`);
  return value;
};
const file = (zip: JSZip, path: string): JSZip.JSZipObject => {
  const part = zip.file(path);
  if (part === null) throw new Error(`Missing part ${path}`);
  return part;
};
export const xml = async (zip: JSZip, path: string): Promise<Document> => {
  const source = await file(zip, path).async("string");
  const parsed = new DOMParser().parseFromString(source, "application/xml");
  if (all(parsed, "parsererror").length > 0) throw new Error(`Invalid XML in ${path}`);
  return parsed;
};

/** A file of one slide with these elements. */
export const pageWith = async (elements: LaidOutElement[]) => {
  const { bytes, notices } = await writePptx({ ...sample, slides: [{ id: "page", elements }] });
  const zip = await JSZip.loadAsync(bytes);
  return { zip, page: await xml(zip, "ppt/slides/slide1.xml"), notices };
};

export const example = async () => {
  const deck = await JSZip.loadAsync((await writePptx(sample)).bytes);
  const slide = await xml(deck, "ppt/slides/slide1.xml");
  const second = await xml(deck, "ppt/slides/slide2.xml");
  return { deck, slide, second };
};
