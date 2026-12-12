import type { ElementAttributes, Theme } from "@agentpages/deck";
import { make, makeSvg } from "../../dom/make.js";
import { aroundOf } from "./around.js";
import { marksOf } from "./marks.js";
import { plotOf, type Room } from "./plot.js";

const sizeOf = (element: HTMLElement): Room => {
  const look = getComputedStyle(element);
  const inner = (whole: number, sides: readonly string[]): number => sides.reduce((left, side) => left - Number.parseFloat(side), whole);
  return {
    width: inner(element.clientWidth, [look.paddingLeft, look.paddingRight]),
    height: inner(element.clientHeight, [look.paddingTop, look.paddingBottom]),
    font: Number.parseFloat(look.fontSize),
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
  const plot = plotOf(csv, { attributes, theme, room: sizeOf(element) });
  if (plot === undefined) {
    element.append(make("p", { attributes: { class: "missing" }, children: ["This chart has no numbers yet."] }));
    return;
  }
  const { width, height, font } = plot;
  element.append(makeSvg("svg", { attributes: { width, height, "font-size": font, "aria-hidden": "true" }, children: [...aroundOf(plot), ...marksOf(plot)] }));
};
