import { InputRule, inputRules } from "prosemirror-inputrules";
import type { Attrs } from "prosemirror-model";
import type { Plugin } from "prosemirror-state";
import { type BlockNodeName, schema } from "../model/schema.js";
import { depthOf, placeOf } from "./blocks.js";

type Shape = [BlockNodeName, Attrs?];

/** Makes a paragraph that starts with `pattern` a block of another kind. */
const turning = (pattern: RegExp, shapeOf: (typed: string) => Shape): InputRule =>
  new InputRule(pattern, (...[{ doc, tr }, [typed], start, end]) => {
    const { parent } = doc.resolve(start);
    if (parent.type !== schema.nodes.paragraph) return null;
    const [name, attrs] = shapeOf(typed.trim());
    return tr.delete(start, end).setBlockType(start, start, schema.nodes[name], { ...placeOf(parent), ...attrs });
  });

/** Puts a divider in place of the dashes. Some systems make two of them one long dash. */
const DIVIDER = new InputRule(/^(?:---|—-)$/u, (...[{ doc, tr }, , start, end]) => {
  const $start = doc.resolve(start);
  return tr.delete(start, end).insert($start.before(), schema.node("divider", { depth: depthOf($start.parent) }));
});

/** What typing Markdown at the start of a paragraph does. */
export const markdown = (): Plugin =>
  inputRules({
    rules: [
      turning(/^#{1,3} $/u, ({ length }) => ["heading", { level: length }]),
      turning(/^[-*] $/u, () => ["list-item", { list: "bullet" }]),
      turning(/^\d+\. $/u, () => ["list-item", { list: "ordered" }]),
      turning(/^> $/u, () => ["quote"]),
      turning(/^```$/u, () => ["code-block"]),
      DIVIDER,
    ],
  });
