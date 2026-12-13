/** Red, green and blue from 0 to 255, and how much of what is behind it a colour hides, from 0 to 1. */
export interface Colour {
  rgb: readonly [number, number, number];
  alpha: number;
}

const PARTS = /rgba?\(([^)]*)\)/gu;

/** Every colour in a value as a browser computes it, such as `rgb(255, 0, 0)` or that of a gradient. */
export const coloursIn = (value: string): Colour[] =>
  [...value.matchAll(PARTS)].map(([, parts]) => {
    const [red = 0, green = 0, blue = 0, alpha = 1] = String(parts).split(/[\s,/]+/u).map(Number);
    return { rgb: [red, green, blue], alpha };
  });

/** A colour over another that hides all behind it. */
export const over = ({ rgb: [red, green, blue], alpha }: Colour, { rgb: [r, g, b] }: Colour): Colour => {
  const mixed = (near: number, far: number): number => near * alpha + far * (1 - alpha);
  return { rgb: [mixed(red, r), mixed(green, g), mixed(blue, b)], alpha: 1 };
};

/** The first part of a colour that is not so dark that its light is in step with it. */
const LIT = 11;

/** https://www.w3.org/TR/WCAG22/#dfn-relative-luminance */
const lightOf = (value: number): number => {
  const share = value / 255;
  return value < LIT ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
};

const luminance = ({ rgb: [red, green, blue] }: Colour): number => 0.2126 * lightOf(red) + 0.7152 * lightOf(green) + 0.0722 * lightOf(blue);

/** https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio */
export const ratioOf = (one: Colour, other: Colour): number => {
  const [light, dark] = [luminance(one), luminance(other)].toSorted((a, b) => b - a);
  return (Number(light) + 0.05) / (Number(dark) + 0.05);
};

export const hexOf = ({ rgb }: Colour): string => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
