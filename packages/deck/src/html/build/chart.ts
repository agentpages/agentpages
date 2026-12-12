import { elementFault } from "../../elements/elements.js";
import type { ElementAttributes } from "../../properties/attributes.js";
import { faultMessage } from "../../properties/check.js";
import { partsOf } from "../css/nodes.js";
import { cut } from "../faults/faults.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import type { TagNode } from "../source/nodes.js";
import { colourIn } from "../values/read.js";
import { isOfKind } from "./attributes.js";
import { type Making, refuse } from "./making.js";

const FORM = 'A chart is a line of JSON, an empty line, and rows with a header, such as {"mark":"bar","x":"month","y":["sales"]}, then month,sales and Jan,12 each on a line of its own';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const parsed = (json: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(json);
    return isRecord(value) ? value : undefined;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
};

/** A colour in the form the store has for it, when it is one. */
const colourText = (value: unknown): unknown => {
  const colour = typeof value === "string" ? orUnfit(() => colourIn(partsOf(value), "#000000")) : undefined;
  return colour === undefined || colour instanceof Unfit ? value : colour;
};

const stored = ([name, value]: [string, unknown]): [string, unknown] => [name, name === "colors" && Array.isArray(value) ? value.map(colourText) : value];

/** What a chart says of itself, and its rows. */
export const chartOf = (making: Making, node: TagNode): { spec: ElementAttributes; csv: string } => {
  const source = node.children.map((child) => ("text" in child ? child.text : "")).join("").replaceAll(/\r\n?/gu, "\n").trim();
  const [json = "", ...rest] = source.split(/\n[ \t]*\n/u);
  const spec = parsed(json);
  if (spec === undefined || rest.length === 0) refuse(making, { node, code: "chart_form", reason: `"${cut(json)}" is not the start of a chart. ${FORM}` });
  const fields: Record<string, unknown> = Object.fromEntries(Object.entries(spec ?? {}).map(stored));
  const csv = rest.join("\n\n");
  if (isOfKind("chart", fields)) return { spec: fields, csv };
  for (const field of Object.entries(fields)) {
    const fault = elementFault("chart", field);
    if (fault !== undefined) refuse(making, { node, code: "chart_form", property: field[0], reason: faultMessage(fault).replace(/\.$/u, "") });
  }
  return { spec: {}, csv };
};
