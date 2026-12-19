import { renderToString } from "katex";
import type { Node } from "prosemirror-model";
import { idOf, isKind } from "../model/places.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { schema } from "../model/schema.js";
import { wordsWithout } from "../review/marks.js";
import { chartOf } from "../visuals/chart.js";
import { isVisual, visualErrors } from "../visuals/check.js";
import type { Edits } from "./types.js";

const NO_ALT = "A picture needs words that say what it shows, as in ![a bar chart of sales by month](file:sales-png).";

/** What KaTeX, which draws formulas in the editor, says is wrong with one. */
const formulaErrors = (tex: string): string[] => {
  try {
    renderToString(tex, { displayMode: true });
    return [];
  } catch (error) {
    return [String(error)];
  }
};

const errorsOf = ({ node, source }: Shown): string[] => {
  if (node.type === schema.nodes.picture) return String(node.attrs.alt).trim() === "" ? [NO_ALT] : [];
  const language = String(node.attrs.language);
  if (!isKind(node, "code") || !isVisual(language)) return [];
  const errors = visualErrors(language, source);
  return errors.length === 0 && language === "latex" ? formulaErrors(source) : errors;
};

const nodesIn = (doc: Node): Node[] => {
  const nodes: Node[] = [];
  doc.descendants((node) => {
    nodes.push(node);
  });
  return nodes;
};

/** What an edit asks for: the document with it, and whether that is a suggestion. */
interface Asked extends Pick<Edits, "suggest"> {
  now: Node;
}

/** A block that an edit makes or changes, and its words: as the document has them, or as a suggestion would. */
interface Shown {
  node: Node;
  source: string;
}

const changedIn = (before: Node, { now, suggest }: Asked): Shown[] => {
  const was = new Map(nodesIn(before).map((node) => [idOf(node), node]));
  return nodesIn(now)
    .filter((node) => was.get(idOf(node))?.eq(node) !== true)
    .map((node) => ({ node, source: wordsWithout(node, suggest === true ? "del" : "ins") }));
};

const fileOf = ({ node, source }: Shown): string | undefined => {
  if (node.type === schema.nodes.picture) return String(node.attrs.file);
  const chart = isKind(node, "code") && node.attrs.language === "chart" ? chartOf(source) : undefined;
  return chart !== undefined && "ok" in chart ? chart.ok.spec.file : undefined;
};

/** The files of the page that the pictures and charts an edit makes or changes show. */
export const filesShown = (before: Node, asked: Asked): string[] => [...new Set(changedIn(before, asked).flatMap((shown) => [fileOf(shown)].filter((file) => file !== undefined)))];

/** Why a visual that an edit makes or changes would not be drawn: what an agent sends is drawn, or not saved. */
export const visualRefusal = (before: Node, asked: Asked): ProseRefusal | undefined => {
  const broken = changedIn(before, asked)
    .map((shown) => ({ node: shown.node, errors: errorsOf(shown) }))
    .find(({ errors }) => errors.length > 0);
  if (broken === undefined) return undefined;
  const what = broken.node.type === schema.nodes.picture ? "picture" : `\`${String(broken.node.attrs.language)}\``;
  return new Refused("visual_invalid", { message: `The ${what} of block ${idOf(broken.node)} would not be drawn, so nothing was saved.\n${broken.errors.join("\n")}` }).refusal;
};
