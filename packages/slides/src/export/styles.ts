import type { SlideElement } from "@agentpages/deck";
import type { TextFrame } from "@agentpages/pptx";
import { px } from "../dom/px.js";
import { sides } from "./paint.js";

export const padding = (css: CSSStyleDeclaration, border: boolean): NonNullable<TextFrame["insets"]> => {
  const values: NonNullable<TextFrame["insets"]> = {};
  for (const edge of sides) {
    const width = border ? px(css.getPropertyValue(`border-${edge}-width`)) : 0;
    values[edge] = width + px(css.getPropertyValue(`padding-${edge}`));
  }
  return values;
};

const visible = (css: CSSStyleDeclaration, key: string): boolean => {
  const value = css.getPropertyValue(key);
  return value !== "" && !value.endsWith("none") && value !== "normal";
};

const rounded = (css: CSSStyleDeclaration, shape?: string): boolean => {
  const corners = [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomLeftRadius, css.borderBottomRightRadius];
  const radius = shape === "ellipse" ? "50%" : shape === "rounded" ? "24px" : "0px";
  return corners.some((value) => value !== "" && value !== radius);
};

export const decoration = (css: CSSStyleDeclaration, shape?: string): string[] => {
  const losses = ["filter", "box-shadow", "text-shadow", "mix-blend-mode"].filter((key) => visible(css, key));
  if (rounded(css, shape)) losses.push("Custom corner radius");
  if (css.opacity !== "" && css.opacity !== "1") losses.push("Element opacity");
  return losses;
};

export const typography = (css: CSSStyleDeclaration, losses: string[]): void => {
  if (visible(css, "font-variant-numeric")) losses.push("font-variant-numeric");
  if (css.writingMode.startsWith("vertical")) losses.push("writing-mode");
  if (!visible(css, "text-decoration-line")) return;
  if (css.textDecorationColor && css.textDecorationColor !== css.color) losses.push("text-decoration-color");
  if (css.textDecorationThickness && css.textDecorationThickness !== "auto") losses.push("text-decoration-thickness");
};

export const effects = (node: Element, one: SlideElement): string[] => {
  const css = getComputedStyle(node);
  const losses: string[] = [];
  if (one.attributes.step !== undefined || one.attributes.enter !== undefined) losses.push("Click animation");
  losses.push(...decoration(css, one.attributes.shape));
  return losses;
};

export const inlineStyles = (css: CSSStyleDeclaration, losses: string[]): void => {
  losses.push(...decoration(css));
  if (visible(css, "background-image") || !["", "transparent", "rgba(0, 0, 0, 0)"].includes(css.backgroundColor)) losses.push("Inline background");
  if (sides.some((side) => px(css.getPropertyValue(`border-${side}-width`)) > 0)) losses.push("Inline border");
  if (visible(css, "transform")) losses.push("Inline transform");
  if (["middle", "bottom", "top"].includes(css.verticalAlign)) losses.push("Inline vertical-align");
};

export const pictureStyles = (css: CSSStyleDeclaration, losses: string[]): void => {
  if (css.objectFit === "" || css.objectFit === "fill") return;
  losses.push(`Picture fit ${css.objectFit}`);
  if (css.objectPosition !== "50% 50%") losses.push("object-position");
};

export const slideStyles = (css: CSSStyleDeclaration): string[] => {
  const losses = decoration(css);
  if (visible(css, "transform")) losses.push("Slide rotation");
  if (sides.some((side) => px(css.getPropertyValue(`border-${side}-width`)) > 0)) losses.push("Slide border");
  return losses;
};
