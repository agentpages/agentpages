import { elementFault } from "../../elements/elements.js";
import type { ElementAttributes } from "../../properties/attributes.js";
import { faultMessage } from "../../properties/check.js";
import { cut } from "../faults/faults.js";
import { isTag, type TagNode } from "../source/nodes.js";
import { isOfKind } from "./attributes.js";
import type { Box } from "./boxes.js";
import { colourText } from "./chart-colour.js";
import { type Making, refuse } from "./making.js";

const FORM = 'A chart is a line of JSON, an empty line, and rows with a header, such as {"mark":"bar","x":"month","y":["sales"]}, then month,sales and Jan,12 each on a line of its own';

type Fields = [name: string, value: unknown][];

const fieldsIn = (json: string): Fields | undefined => {
  try {
    const value: unknown = JSON.parse(json);
    return value instanceof Object && !Array.isArray(value) ? Object.entries(value) : undefined;
  } catch {
    return undefined;
  }
};

/** An empty line, between what a chart says of itself and its rows. */
const EMPTY_LINE = /\n[ \t]*\n/u;

/** The words in a chart. A tag in it would lose some of them. */
const sourceOf = (making: Making, { children }: TagNode): string => {
  for (const child of children) if (isTag(child)) refuse(making, { node: child, code: "chart_form", reason: "A chart holds words alone. Write &lt; for a <" });
  return children.flatMap((child) => (isTag(child) ? [] : child.text)).join("").replaceAll(/\r\n?/gu, "\n").trim();
};

/** What a chart says of itself, and its rows, or nothing when it is refused. */
export const chartOf = (making: Making, { node, look }: Box): { spec: ElementAttributes; csv: string } | undefined => {
  const source = sourceOf(making, node);
  const end = source.search(EMPTY_LINE);
  const json = end === -1 ? source : source.slice(0, end);
  const csv = source.slice(json.length).trim();
  const written = csv === "" ? undefined : fieldsIn(json);
  if (written === undefined) {
    refuse(making, { node, code: "chart_form", reason: `"${cut(json)}" is not the start of a chart. ${FORM}` });
    return undefined;
  }
  const current = look.environment.inherited.color;
  const fields: Record<string, unknown> = Object.fromEntries(written.map(([name, value]) => [name, name === "colors" && Array.isArray(value) ? value.map((one) => colourText(one, current)) : value]));
  if (isOfKind("chart", fields)) return { spec: fields, csv };
  for (const field of Object.entries(fields)) {
    const fault = elementFault("chart", field);
    if (fault !== undefined) refuse(making, { node, code: "chart_form", property: field[0], reason: faultMessage(fault).replace(/\.$/u, "") });
  }
  return undefined;
};
