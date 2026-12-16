import { ParseError, renderToString } from "katex";
import type { Node } from "prosemirror-model";
import { idOf, isKind } from "../model/places.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { schema } from "../model/schema.js";
import { chartOf } from "../visuals/chart.js";
import { isVisual, visualErrors } from "../visuals/check.js";

const NO_ALT = "A picture needs words that say what it shows, as in ![a bar chart of sales by month](file:sales-png).";

/** What KaTeX, which draws formulas in the editor, says is wrong with one. */
const formulaErrors = (tex: string): string[] => {
  try {
    renderToString(tex, { displayMode: true, output: "mathml", throwOnError: true });
    return [];
  } catch (error) {
    if (error instanceof ParseError) return [error.message];
    throw error;
  }
};

const errorsOf = (node: Node): string[] => {
  if (node.type === schema.nodes.picture) return String(node.attrs.alt).trim() === "" ? [NO_ALT] : [];
  const language = String(node.attrs.language);
  if (!isKind(node, "code") || !isVisual(language)) return [];
  const errors = visualErrors(language, node.textContent);
  return errors.length === 0 && language === "latex" ? formulaErrors(node.textContent) : errors;
};

const nodesIn = (doc: Node): Node[] => {
  const nodes: Node[] = [];
  doc.descendants((node) => {
    nodes.push(node);
  });
  return nodes;
};

const changedIn = (before: Node, after: Node): Node[] => {
  const was = new Map(nodesIn(before).map((node) => [idOf(node), node]));
  return nodesIn(after).filter((node) => was.get(idOf(node))?.eq(node) !== true);
};

const fileOf = (node: Node): string | undefined => {
  if (node.type === schema.nodes.picture) return String(node.attrs.file);
  const chart = isKind(node, "code") && node.attrs.language === "chart" ? chartOf(node.textContent) : undefined;
  return chart !== undefined && "ok" in chart ? chart.ok.spec.file : undefined;
};

/** The files of the page that the pictures and charts an edit makes or changes show. */
export const filesShown = (before: Node, after: Node): string[] => [...new Set(changedIn(before, after).flatMap((node) => [fileOf(node)].filter((file) => file !== undefined)))];

/** Why a visual that an edit makes or changes would not be drawn: what an agent sends is drawn, or not saved. */
export const visualRefusal = (before: Node, after: Node): ProseRefusal | undefined => {
  const broken = changedIn(before, after)
    .map((node) => ({ node, errors: errorsOf(node) }))
    .find(({ errors }) => errors.length > 0);
  if (broken === undefined) return undefined;
  const what = broken.node.type === schema.nodes.picture ? "picture" : `\`${String(broken.node.attrs.language)}\``;
  return new Refused("visual_invalid", { message: `The ${what} of block ${idOf(broken.node)} would not be drawn, so nothing was saved.\n${broken.errors.join("\n")}` }).refusal;
};
