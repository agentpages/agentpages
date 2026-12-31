import type { Placement, PptxNotice } from "@agentpages/pptx";
import type { SlideView } from "../draw/slide-view.js";
import type { SlideLayout, Source } from "../draw/source.js";
import type { StillImages } from "./images.js";
import type { Paint } from "./paint.js";

export interface Measuring extends Pick<Source, "contents" | "theme">, SlideLayout {
  slideWidth: number;
  slide: string;
  nodes: SlideView["elements"];
  images: StillImages;
  notices: PptxNotice[];
  palette: Paint["palette"];
}

export interface Measured extends Measuring, Paint {
  node: Element;
  place: Placement;
}
