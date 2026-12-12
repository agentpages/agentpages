import type { ElementAttributes, Theme } from "@agentpages/deck";
import { make, makeSvg } from "../../dom/make.js";
import { aroundOf } from "./around.js";
import { marksOf } from "./marks.js";
import { plotOf, type Room } from "./plot.js";

const px = (length: string): number => Number(length.replace("px", ""));

const roomOf = (element: HTMLElement): Room => {
  const look = getComputedStyle(element);
  return {
    width: element.clientWidth - px(look.paddingLeft) - px(look.paddingRight),
    height: element.clientHeight - px(look.paddingTop) - px(look.paddingBottom),
    font: px(look.fontSize),
  };
};

export interface ChartSource {
  csv: string;
  attributes: ElementAttributes;
  theme: Theme;
}

/** Draws a chart into an element, as large as the element is. */
export const drawChart = (element: HTMLElement, { csv, attributes, theme }: ChartSource): void => {
  element.replaceChildren();
  const plot = plotOf(csv, { attributes, theme, room: roomOf(element) });
  if (plot === undefined) {
    element.append(make("p", { attributes: { class: "missing" }, children: ["This chart has no numbers yet."] }));
    return;
  }
  const { width, height, font } = plot;
  element.append(makeSvg("svg", { attributes: { width, height, "font-size": font, "aria-hidden": "true" }, children: [...aroundOf(plot), ...marksOf(plot)] }));
};
