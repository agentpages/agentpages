import type { Node } from "prosemirror-model";
import { idOf, isKind } from "../model/places.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { schema } from "../model/schema.js";
import { isVisual, visualErrors } from "../visuals/check.js";

const NO_ALT = "A picture needs words that say what it shows, as in ![a bar chart of sales by month](file:sales-png).";

const errorsOf = (node: Node): string[] => {
  if (node.type === schema.nodes.picture) return String(node.attrs.alt).trim() === "" ? [NO_ALT] : [];
  const language = String(node.attrs.language);
  return isKind(node, "code") && isVisual(language) ? visualErrors(language, node.textContent) : [];
};

const nodesIn = (doc: Node): Node[] => {
  const nodes: Node[] = [];
  doc.descendants((node) => {
    nodes.push(node);
  });
  return nodes;
};

/** Why a visual that an edit makes or changes would not be drawn: what an agent sends is drawn, or not saved. */
export const visualRefusal = (before: Node, after: Node): ProseRefusal | undefined => {
  const was = new Map(nodesIn(before).map((node) => [idOf(node), node]));
  const broken = nodesIn(after)
    .filter((node) => was.get(idOf(node))?.eq(node) !== true)
    .map((node) => ({ node, errors: errorsOf(node) }))
    .find(({ errors }) => errors.length > 0);
  if (broken === undefined) return undefined;
  const what = broken.node.type === schema.nodes.picture ? "picture" : `\`${String(broken.node.attrs.language)}\``;
  return new Refused("visual_invalid", { message: `The ${what} of block ${idOf(broken.node)} would not be drawn, so nothing was saved.\n${broken.errors.join("\n")}` }).refusal;
};
