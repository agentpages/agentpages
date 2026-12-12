import type { ElementAttributes, Style } from "@agentpages/deck";
import { make, makeSvg } from "../dom/make.js";
import { dress } from "./style.js";
import { strokeOf } from "./stroke.js";

/** The corners of the shapes that are no box, in % of it. */
const CORNERS: { readonly [K in NonNullable<ElementAttributes["shape"]>]?: string } = {
  diamond: "50 0,100 50,50 100,0 50",
  triangle: "50 0,100 100,0 100",
  arrow: "0 25,65 25,65 0,100 50,65 100,65 75,0 75",
  star: "50 0,61 35,98 35,68 57,79 91,50 70,21 91,32 57,2 35,39 35",
  callout: "0 0,100 0,100 78,40 78,22 100,22 78,0 78",
};

const SIDES = ["top", "right", "bottom", "left"] as const;

const RADII = ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"] as const;

const roundedBy = (radius: string, look: Style): Style => Object.fromEntries(RADII.filter((name) => look[name] === undefined).map((name) => [name, radius]));

const percent = (corner: string): string => corner.replaceAll(/\d+/gu, "$&%");

/** The border of a shape that is no box, as a line around its corners. */
const outlineOf = (corners: string, look: Style): SVGElement[] => {
  const stroke = strokeOf(look["border-top"]);
  if (stroke === undefined) return [];
  const around = makeSvg("polygon", { attributes: { points: corners, "vector-effect": "non-scaling-stroke", ...stroke.attributes } });
  return [makeSvg("svg", { attributes: { class: "behind", viewBox: "0 0 100 100", preserveAspectRatio: "none" }, children: [around] })];
};

/** Draws a shape behind what it holds. `look` is all of its look: a shape that is no box has its fill and border in what is drawn. */
export const drawShape = (element: HTMLElement, { shape = "rect", look }: { shape: ElementAttributes["shape"]; look: Style }): void => {
  const corners = CORNERS[shape];
  if (corners === undefined) {
    dress(element, shape === "ellipse" ? roundedBy("50%", look) : shape === "rounded" ? roundedBy("24px", look) : {});
    return;
  }
  const fill = dress(make("div", { attributes: { class: "behind" } }), { background: look.background ?? "transparent" });
  fill.style.clipPath = `polygon(${percent(corners)})`;
  element.style.isolation = "isolate";
  element.style.background = "none";
  for (const side of SIDES) element.style.setProperty(`border-${side}`, "none");
  element.prepend(fill, ...outlineOf(corners, look));
};
