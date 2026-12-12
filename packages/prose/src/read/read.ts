import type { DocView } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { blockNamed } from "./named.js";
import { blocksOf, partOf } from "../model/places.js";
import { orRefusal, type ProseRefusal } from "../model/refusal.js";
import { find } from "./find.js";
import { hitLines } from "./hits.js";
import { outlineOf, rootLine, viewIn } from "./lines.js";

export type ReadResult = { text: string } | { refusal: ProseRefusal };

const MOST_HITS = 20;

const textFor = (doc: Node, view: DocView): string => {
  const blocks = blocksOf(doc);
  if (view.kind === "outline" || (view.kind === "document" && blocks.length === 0)) return `${rootLine(doc)}\n${outlineOf(blocks)}`;
  if (view.kind === "document") return `${rootLine(doc)}\n${viewIn(blocks, blocks)}`.trimEnd();
  if (view.kind === "block") return viewIn(blocks, partOf(blocks, blockNamed(blocks, view.id)));
  const hits = find(blocks, view.text);
  return hits.length === 0 ? "Not found." : hitLines(blocks, { hits, most: MOST_HITS });
};

/** Reads a document, every block of which has an id. */
export const read = (doc: Node, view: DocView): ReadResult => orRefusal(() => ({ text: textFor(doc, view) }));
