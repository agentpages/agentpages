import type { ElementAttributes, Style } from "@agentpages/deck";
import { make, makeSvg } from "@agentpages/parts";
import { dress } from "./style.js";
import { strokeOf } from "./stroke.js";

type ShapeName = NonNullable<ElementAttributes["shape"]>;

type Look = (element: HTMLElement | SVGElement, look: Style) => void;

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

/** A shape that is no box, by its corners in % of it. Its fill and border are in what is drawn behind what it holds. */
const cornered =
  (corners: string): Look =>
  (element, look) => {
    const fill = dress(make("div", { attributes: { class: "behind" } }), { background: look.background ?? "transparent" });
    fill.style.clipPath = `polygon(${percent(corners)})`;
    element.style.isolation = "isolate";
    element.style.background = "none";
    for (const side of SIDES) element.style.setProperty(`border-${side}`, "none");
    element.prepend(fill, ...outlineOf(corners, look));
  };

const rounded =
  (radius: string): Look =>
  (element, look) => {
    dress(element, roundedBy(radius, look));
  };

const LOOKS: Readonly<Record<ShapeName, Look>> = {
  rect: () => {},
  rounded: rounded("24px"),
  ellipse: rounded("50%"),
  diamond: cornered("50 0,100 50,50 100,0 50"),
  triangle: cornered("50 0,100 100,0 100"),
  arrow: cornered("0 25,65 25,65 0,100 50,65 100,65 75,0 75"),
  star: cornered("50 0,61 35,98 35,68 57,79 91,50 70,21 91,32 57,2 35,39 35"),
  callout: cornered("0 0,100 0,100 78,40 78,22 100,22 78,0 78"),
};

/** Gives an element the form of a shape. `look` is all of the look that it has. */
export const drawShape = (element: HTMLElement | SVGElement, { shape, look }: { shape: ShapeName; look: Style }): void => {
  LOOKS[shape](element, look);
};
