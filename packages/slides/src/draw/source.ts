import type { SlideElement, Theme } from "@agentpages/deck";
import type { Area, Point } from "../arrange/geometry/area.js";
import type { Pictures } from "@agentpages/parts";
import type { Contents } from "../words/words.js";
import type { BoxOf } from "./line.js";

/** Where things are on a slide once it is laid out, in px of the slide. */
export interface SlideLayout {
  boxOf: BoxOf;
  areaOf: (element: Element) => Area;
  /** How large a px of the slide is in the window, and where the slide begins there. */
  scale: number;
  origin: Point;
  /** How wide the border of the slide is at its left and its top. */
  border: Point;
}

/** Draws what goes by where other things are, or by its own size, once the slide is laid out. */
export type Late = (layout: SlideLayout) => void;

/** What a slide is drawn from beside its elements. */
export interface Source {
  theme: Theme;
  contents: Contents;
  pictures: Pictures;
  /** Whether nothing on the slide plays, as in the strip. */
  isStill: boolean;
}

/** What drawing one slide goes by and leaves. */
export interface Drawing extends Source {
  /** The pictures and videos that were on the slide before, by the ids of their elements. One that stays does not blink. */
  before: ReadonlyMap<string, Element>;
  /** Everything drawn so far, by the ids of the elements. */
  drawn: Map<string, HTMLElement | SVGElement>;
  late: Late[];
  /** Draws elements that stand together. */
  elements: (elements: readonly SlideElement[]) => Element[];
}

/** Draws one element, without its look. */
export type Draw = (one: SlideElement, drawing: Drawing) => HTMLElement | SVGElement;
