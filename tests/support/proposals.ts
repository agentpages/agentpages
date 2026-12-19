import { coversIn, decided, edit, schema } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { counting, markdownOf, NAMES } from "./prose.ts";

/** A table of three rows of three cells. */
export const GRID = "| a | b | e |\n|---|---|---|\n| c | d | f |\n| g | h | i |";

/** The cell of the second row and column of the table `a0`. */
export const CELL = { blocks: ["a0"], row: 2, col: 2 };

/** A document once every suggestion in it is accepted, or rejected. */
export const decidedOn = (doc: Node, accept: boolean): Node => {
  const deciding = new Transform(doc);
  decided(deciding, { suggestion: "all", accept });
  return deciding.doc;
};

/** Each block of a document in a line: its kind and its words, or its Markdown. */
export const shown = (doc: Node): string => doc.children.map((node) => `${String(node.attrs.kind ?? node.type.name)}${String(node.attrs.level ?? "")}:${node.isTextblock ? node.textContent : markdownOf(schema.node("doc", null, [node]))}`).join("\n");

/** A document after ops of Ann, made or suggested. */
export const editedBy = (doc: Node, asked: { ops: DocOp[]; suggest: boolean }): Node => {
  const result = edit(doc, { ...asked, by: { id: "v-ann" }, random: counting(), names: NAMES });
  if ("refusal" in result) throw new Error(result.refusal.message);
  return result.transform.doc;
};

/** What is proposed of each block, row and cell, by its words, and what it would stand after. */
export const proposals = (doc: Node): string[] => {
  const words = new Map<unknown, string>();
  doc.descendants((node) => { words.set(node.attrs.id, node.isTextblock ? node.textContent : node.type.name); });
  const all: string[] = [];
  doc.descendants((node) => {
    for (const { kind, fields } of node.isInline ? [] : coversIn(node)) all.push(`${node.type.name} ${node.textContent} ${kind}${fields.after === undefined ? "" : ` after ${String(words.get(fields.after))}`}`);
  });
  return all;
};
