import type { Node } from "prosemirror-model";
import { blockNamed } from "../model/named.js";
import { blocksOf, partOf } from "../model/places.js";
import { orRefusal, type Refusal } from "../model/refusal.js";
import { find } from "./find.js";
import { hitLines } from "./hits.js";
import { lineIn, rootLine, viewIn } from "./lines.js";

/** What to read: every block in a line, everything, one block with what it holds or its section, or where some words are. */
export type ReadView = { kind: "outline" } | { kind: "document" } | { kind: "block"; id: string } | { kind: "search"; text: string };

export type ReadResult = { text: string } | { refusal: Refusal };

const MOST_HITS = 20;

const textFor = (doc: Node, view: ReadView): string => {
  const blocks = blocksOf(doc);
  if (view.kind === "outline") return [rootLine(doc), ...blocks.map(lineIn(blocks))].join("\n");
  if (view.kind === "document") return `${rootLine(doc)}\n${viewIn(blocks, blocks)}`.trimEnd();
  if (view.kind === "block") return viewIn(blocks, partOf(blocks, blockNamed(blocks, view.id)));
  const hits = find(blocks, view.text);
  return hits.length === 0 ? "Not found." : hitLines(blocks, { hits, most: MOST_HITS });
};

/** Reads a document, every block of which has an id. */
export const read = (doc: Node, view: ReadView): ReadResult => orRefusal(() => ({ text: textFor(doc, view) }));
