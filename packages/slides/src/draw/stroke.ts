/** A line as CSS says it of a border, such as `4px dashed #1a7fc2`. */
export interface Stroke {
  width: number;
  /** Such as `dashed`. */
  kind: string;
  colour: string;
  /** What SVG takes to draw it. */
  attributes: Record<string, string>;
}

const DASHES: Readonly<Record<string, (width: number) => Record<string, string>>> = {
  dashed: (width) => ({ "stroke-dasharray": `${String(width * 4)} ${String(width * 3)}` }),
  dotted: (width) => ({ "stroke-dasharray": `0 ${String(width * 2.5)}`, "stroke-linecap": "round" }),
};

/** Undefined for a border that is not drawn. */
export const strokeOf = (border = "none"): Stroke | undefined => {
  if (border === "none") return undefined;
  const [size, kind, colour] = border.split(" ");
  const width = Number(String(size).replace("px", ""));
  return { width, kind: String(kind), colour: String(colour), attributes: { stroke: String(colour), "stroke-width": String(width), fill: "none", ...DASHES[String(kind)]?.(width) } };
};
