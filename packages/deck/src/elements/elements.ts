import { ELEMENT_ATTRIBUTES, type ElementAttributes, type Rules } from "../properties/attributes.js";
import { attributeFault, type PropertyFault, type PropertyWrite } from "../properties/check.js";
import { oneOf } from "../properties/rule.js";
import type { Style } from "../properties/styles.js";

export const ELEMENT_KINDS = ["text", "group", "picture", "video", "shape", "line", "chart", "drawing", "frame"] as const;

export type ElementKind = (typeof ELEMENT_KINDS)[number];

type AttributeName = keyof ElementAttributes;

const OF_ALL: readonly AttributeName[] = ["step", "enter", "locked", "lang", "dir"];

const OF_KIND: Readonly<Record<ElementKind, readonly AttributeName[]>> = {
  text: ["tag"],
  group: [],
  picture: ["file", "alt", "crop-top", "crop-right", "crop-bottom", "crop-left"],
  video: ["file", "poster", "alt", "sound", "loop", "start"],
  shape: ["shape", "alt"],
  line: ["from", "to", "route", "head", "alt"],
  chart: ["mark", "x", "y", "title", "stacked", "range", "colors", "labels", "axis", "unit", "highlight", "alt"],
  drawing: ["alt"],
  frame: ["page", "alt"],
};

/** The attributes that elements of a kind may have. */
export const attributesOf = (kind: ElementKind): AttributeName[] => [...OF_KIND[kind], ...OF_ALL];

/** What is wrong with an attribute of an element of a kind and its value, if anything. */
export const elementFault = (kind: ElementKind, attribute: PropertyWrite): PropertyFault | undefined =>
  attributeFault({ names: attributesOf(kind), rules: ELEMENT_ATTRIBUTES }, attribute);

/** Whether elements of a kind hold others. */
export const holdsElements = (kind: ElementKind): boolean => kind === "group" || kind === "shape";

/** One thing on a slide. What it holds is painted over it, in order. */
export interface SlideElement {
  id: string;
  kind: ElementKind;
  /** The ids of its styles of the theme. They apply in the order of the theme, and `style` over them. */
  classes: string[];
  style: Style;
  attributes: ElementAttributes;
  children: SlideElement[];
}

/** What a slide has beside its look. */
export interface SlideAttributes {
  /** How the slide after it comes in. */
  transition?: "none" | "fade" | "push" | "move";
  lang?: string;
  dir?: "ltr" | "rtl" | "auto";
}

export const SLIDE_ATTRIBUTES: Rules<SlideAttributes> = {
  transition: oneOf("none", "fade", "push", "move"),
  lang: ELEMENT_ATTRIBUTES.lang,
  dir: ELEMENT_ATTRIBUTES.dir,
};

/** What is wrong with an attribute of a slide and its value, if anything. */
export const slideFault = (name: string, value: unknown): PropertyFault | undefined => attributeFault({ names: ["transition", "lang", "dir"], rules: SLIDE_ATTRIBUTES }, [name, value]);

/** A slide, with what is on it in the order it is painted. It is laid out as a group is. */
export interface Slide {
  classes: string[];
  style: Style;
  attributes: SlideAttributes;
  elements: SlideElement[];
}
