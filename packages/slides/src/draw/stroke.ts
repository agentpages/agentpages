/** A line as CSS says it of a border, such as `4px dashed #1a7fc2`. */
export interface Stroke {
  width: number;
  colour: string;
  /** What SVG takes to draw it. */
  attributes: Record<string, string>;
}

const DASHES: Readonly<Record<string, (width: number) => Record<string, string>>> = {
  dashed: (width) => ({ "stroke-dasharray": `${String(width * 4)} ${String(width * 3)}` }),
  dotted: (width) => ({ "stroke-dasharray": `0 ${String(width * 2.5)}`, "stroke-linecap": "round" }),
};

/** Undefined for a border that is not drawn. */
export const strokeOf = (border: string | undefined): Stroke | undefined => {
  const [, size = "0", kind = "", colour = ""] = /^([\d.]+)px (\S+) (.+)$/u.exec(border ?? "") ?? [];
  const width = Number(size);
  if (width === 0) return undefined;
  return { width, colour, attributes: { stroke: colour, "stroke-width": size, fill: "none", ...DASHES[kind]?.(width) } };
};
