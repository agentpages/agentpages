import type { Edge, Fill, Pen } from "@agentpages/pptx";
import { px } from "../dom/px.js";
import { strokeOf } from "../draw/stroke.js";
import type { Palette } from "./theme.js";

export interface Paint {
  palette: Palette;
  losses: string[];
}

const angles: Record<string, number> = {
  "to right": 0, "to bottom right": 45, "to bottom": 90, "to bottom left": 135,
  "to left": 180, "to top left": 225, "to top": 270, "to top right": 315,
};

const angleOf = (value: string): number => value.endsWith("deg") ? Number(value.slice(0, -3)) - 90 : Number(angles[value]);

const gradient = (image: string, { palette, losses }: Paint): Fill | undefined => {
  const colors = Array.from(image.matchAll(/rgba?\([^)]+\)|#[\da-f]+/giu), ([color]) => color);
  const [first, last] = colors;
  if (first === undefined || last === undefined || colors.length > 2) return undefined;
  const stops = [palette.ink(first), palette.ink(last)] as const;
  if (/[\d.]+(?:%|px)/u.test(image)) losses.push("Gradient stop positions");
  if (image.startsWith("radial-gradient(")) return { gradient: "radial", stops };
  const direction = image.slice(image.indexOf("(") + 1, image.indexOf(first)).replace(/,\s*$/u, "");
  const angle = angleOf(direction || "to bottom");
  return Number.isFinite(angle) ? { gradient: "linear", angle, stops } : undefined;
};

export const background = (css: CSSStyleDeclaration, paint: Paint): Fill | undefined => {
  const image = css.backgroundImage;
  if (image !== "none" && image !== "") {
    const fill = gradient(image, paint);
    if (fill !== undefined) return fill;
    paint.losses.push("Unsupported background image");
  }
  const value = css.backgroundColor;
  return value === "" || value === "transparent" || value === "rgba(0, 0, 0, 0)" ? undefined : paint.palette.ink(value);
};

const dash = (value: string): NonNullable<Pen["style"]> => value === "dotted" || value === "dashed" ? value : "solid";

export const pen = (border: string | undefined, palette: Palette): Pen | undefined => {
  const line = strokeOf(border);
  if (line === undefined) return undefined;
  return { width: line.width, color: palette.ink(line.colour), style: dash(String(border).split(" ")[1] ?? "") };
};

export const borders = (css: CSSStyleDeclaration, palette: Palette): Partial<Record<Edge, Pen>> => {
  const result: Partial<Record<Edge, Pen>> = {};
  for (const side of ["left", "right", "top", "bottom"] as const) {
    const property = (name: string): string => css.getPropertyValue(`border-${side}-${name}`);
    const width = px(property("width"));
    if (width > 0) result[side] = { width, color: palette.ink(property("color")), style: dash(property("style")) };
  }
  return result;
};

export const paintOf = (element: Element, paint: Paint): { fill?: Fill; stroke?: Pen } => {
  const css = getComputedStyle(element);
  const fill = background(getComputedStyle(element.querySelector(":scope > div.behind") ?? element), paint);
  const sides = borders(css, paint.palette);
  const [stroke] = Object.values(sides);
  if (stroke !== undefined && new Set(["top", "right", "bottom", "left"].map((side) => css.getPropertyValue(`border-${side}`))).size > 1) paint.losses.push("Unequal sides of the outline");
  return { ...(fill !== undefined && { fill }), ...(stroke !== undefined && { stroke }) };
};
