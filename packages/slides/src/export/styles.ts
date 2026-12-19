import type { SlideElement } from "@agentpages/deck";
import type { PptxSide } from "@agentpages/pptx";
import { px } from "@agentpages/parts";
import { isClear, sides } from "./paint.js";

export const padding = (css: CSSStyleDeclaration, border: boolean): Record<PptxSide, number> => {
  const inside = (edge: PptxSide): number => (border ? px(css.getPropertyValue(`border-${edge}-width`)) : 0) + px(css.getPropertyValue(`padding-${edge}`));
  return { left: inside("left"), right: inside("right"), top: inside("top"), bottom: inside("bottom") };
};

const visible = (css: CSSStyleDeclaration, key: string): boolean => {
  const value = css.getPropertyValue(key);
  return !["", "normal"].includes(value) && !value.endsWith("none");
};

export const isBordered = (css: CSSStyleDeclaration): boolean => sides.some((side) => px(css.getPropertyValue(`border-${side}-width`)) > 0);

const RADII: Readonly<Record<string, string>> = { ellipse: "50%", rounded: "24px" };

const rounded = (css: CSSStyleDeclaration, shape?: string): boolean => {
  const corners = [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomLeftRadius, css.borderBottomRightRadius];
  return corners.some((value) => value !== (RADII[String(shape)] ?? "0px"));
};

export const decoration = (css: CSSStyleDeclaration, shape?: string): string[] => {
  const losses = ["filter", "box-shadow", "text-shadow", "mix-blend-mode"].filter((key) => visible(css, key));
  if (rounded(css, shape)) losses.push("Custom corner radius");
  if (css.opacity !== "1") losses.push("Element opacity");
  return losses;
};

export const typography = (css: CSSStyleDeclaration, losses: string[]): void => {
  if (visible(css, "font-variant-numeric")) losses.push("font-variant-numeric");
  if (css.writingMode.startsWith("vertical")) losses.push("writing-mode");
  if (!visible(css, "text-decoration-line")) return;
  if (css.textDecorationColor !== css.color) losses.push("text-decoration-color");
  if (css.textDecorationThickness !== "auto") losses.push("text-decoration-thickness");
};

export const effects = (node: Element, one: SlideElement): string[] => {
  const css = getComputedStyle(node);
  const { step, enter, shape } = one.attributes;
  return [...(step === undefined && enter === undefined ? [] : ["Click animation"]), ...decoration(css, shape)];
};

export const inlineStyles = (css: CSSStyleDeclaration, losses: string[]): void => {
  losses.push(...decoration(css));
  if (visible(css, "background-image") || !isClear(css.backgroundColor)) losses.push("Inline background");
  if (isBordered(css)) losses.push("Inline border");
  if (visible(css, "transform")) losses.push("Inline transform");
  if (["middle", "bottom", "top"].includes(css.verticalAlign)) losses.push("Inline vertical-align");
};

export const pictureStyles = (css: CSSStyleDeclaration, losses: string[]): void => {
  if (css.objectFit === "fill") return;
  losses.push(`Picture fit ${css.objectFit}`);
  if (css.objectPosition !== "50% 50%") losses.push("object-position");
};

export const slideStyles = (css: CSSStyleDeclaration): string[] => {
  const losses = decoration(css);
  if (visible(css, "transform")) losses.push("Slide rotation");
  if (isBordered(css)) losses.push("Slide border");
  return losses;
};
