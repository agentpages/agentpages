import type { PptxSide, Fill, Pen } from "@agentpages/pptx";
import { px } from "@agentpages/parts";
import { strokeOf } from "../draw/stroke.js";
import type { Palette } from "./theme.js";

export interface Paint {
  palette: Palette;
  losses: string[];
}

const ANGLES: Readonly<Record<string, number>> = {
  "": 90, "to right": 0, "to right bottom": 45, "to left bottom": 135, "to left": 180, "to left top": 225, "to top": 270, "to right top": 315,
};

/** Browsers give each colour as `rgb()` or `rgba()`. */
const COLOR = /rgba?\([^)]+\)/gu;

const channels = (color: string): [number, number, number, number] => {
  const [r = 0, g = 0, b = 0, a = 1] = Array.from(color.matchAll(/[\d.]+/gu), ([part]) => Number(part));
  return [r, g, b, a];
};

const over = (top: string, bottom: string): string => {
  const [tr, tg, tb, ta] = channels(top);
  const [br, bg, bb, ba] = channels(bottom);
  if (ta === 1 || ba === 0) return top;
  const alpha = ta + ba * (1 - ta);
  const mix = (a: number, b: number): number => Math.round((a * ta + b * ba * (1 - ta)) / alpha);
  return `rgba(${String(mix(tr, br))}, ${String(mix(tg, bg))}, ${String(mix(tb, bb))}, ${String(alpha)})`;
};

const gradient = (css: CSSStyleDeclaration, { palette, losses }: Paint): Fill | undefined => {
  const image = css.backgroundImage;
  const colors = Array.from(image.matchAll(COLOR), ([color]) => color);
  if (colors.length !== 2) return undefined;
  if (!/\)(?: 0%)?, [^)]+\)(?: 100%)?\)/u.test(image)) losses.push("Gradient stop positions");
  const stop = (color: string | undefined) => palette.ink(over(String(color), css.backgroundColor));
  const stops = [stop(colors[0]), stop(colors[1])] as const;
  const form = image.slice(image.indexOf("(") + 1, image.search(COLOR)).replace(", ", "");
  if (image.startsWith("linear")) return { angle: ANGLES[form] ?? Number(form.slice(0, -3)) - 90, stops };
  if (!["", "circle"].includes(form)) losses.push("Radial gradient geometry");
  return { stops };
};

const placement = (css: CSSStyleDeclaration, { losses }: Paint): void => {
  if (!/^(?:auto[ ,]*)*$/u.test(css.backgroundSize)) losses.push("Background size");
  if (!/^(?:0(?:%|px)[ ,]*)*$/u.test(css.backgroundPosition)) losses.push("Background position");
};

export const isClear = (color: string): boolean => color === "rgba(0, 0, 0, 0)";

export const background = (css: CSSStyleDeclaration, paint: Paint): Fill | undefined => {
  if (css.backgroundImage !== "none") {
    const fill = gradient(css, paint);
    if (fill === undefined) paint.losses.push("Unsupported background image");
    else {
      placement(css, paint);
      return fill;
    }
  }
  return isClear(css.backgroundColor) ? undefined : paint.palette.ink(css.backgroundColor);
};

const DASHES: Readonly<Record<string, Pen["style"]>> = { dashed: "dashed", dotted: "dotted" };

export const pen = (border: string | undefined, palette: Palette): Pen | undefined => {
  const line = strokeOf(border);
  if (line === undefined) return undefined;
  return { width: line.width, color: palette.ink(line.colour), style: DASHES[line.kind] };
};

export const sides = ["left", "right", "top", "bottom"] as const;

export const borders = (css: CSSStyleDeclaration, palette: Palette): Partial<Record<PptxSide, Pen>> => {
  const result: Partial<Record<PptxSide, Pen>> = {};
  for (const side of sides) {
    const property = (name: string): string => css.getPropertyValue(`border-${side}-${name}`);
    const width = px(property("width"));
    if (width > 0) result[side] = { width, color: palette.ink(property("color")), style: DASHES[property("style")] };
  }
  return result;
};
