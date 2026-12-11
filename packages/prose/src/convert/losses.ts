import type { Node } from "prosemirror-model";
import { CHIPS } from "../model/schema.js";

/** What a document holds that a file may not. */
export type Carried = "underline" | "color" | "highlight" | "chip" | "align" | "toggle" | "contents" | "pending" | "merged" | "shading" | "width";

const SAID: Record<Carried, string> = {
  underline: "Underlines were dropped.",
  color: "Text colours were dropped.",
  highlight: "Highlights were dropped.",
  chip: "Chips became their labels.",
  align: "Alignment was dropped.",
  toggle: "Toggles are open, with what they hide shown below them.",
  contents: "The table of contents was dropped.",
  pending: "Blocks still being written were dropped.",
  merged: "Merged cells were split.",
  shading: "Cell colours were dropped.",
  width: "Column widths were dropped.",
};

const markCarried = (name: string): Carried | undefined =>
  CHIPS.some((chip) => chip === name) ? "chip" : (["underline", "color", "highlight"] as const).find((feature) => feature === name);

const cellFeatures = ({ attrs }: Node): Carried[] => [
  ...(attrs.colspan !== 1 || attrs.rowspan !== 1 ? (["merged"] as const) : []),
  ...(attrs.color === null ? [] : (["shading"] as const)),
  ...(attrs.width === null ? [] : (["width"] as const)),
];

const textFeatures = ({ attrs }: Node): Carried[] => [...(attrs.kind === "toggle" ? (["toggle"] as const) : []), ...(attrs.align === null ? [] : (["align"] as const))];

const NODE_FEATURES: Record<string, (node: Node) => Carried[]> = {
  contents: () => ["contents"],
  pending: () => ["pending"],
  cell: cellFeatures,
  textblock: textFeatures,
  text: ({ marks }) => marks.flatMap(({ type }) => markCarried(type.name) ?? []),
};

const featuresOf = (node: Node): Carried[] => NODE_FEATURES[node.type.name]?.(node) ?? [];

/** What of a document a file that keeps only `kept` does not carry, in words for a person or an agent. */
export const lossesIn = (doc: Node, kept: ReadonlySet<Carried>): string[] => {
  const found = new Set<Carried>();
  doc.descendants((node) => {
    for (const feature of featuresOf(node)) if (!kept.has(feature)) found.add(feature);
  });
  return [...found].map((feature) => SAID[feature]);
};
