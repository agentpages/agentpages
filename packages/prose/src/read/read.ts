import type { DocNames, DocTab, DocView } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { named, refusalNamed } from "../markdown/naming.js";
import { type Block, blocksOf, partOf } from "../model/places.js";
import { blockNamed } from "./named.js";
import { orRefusal, type ProseRefusal } from "../model/refusal.js";
import { find, findLabelled, type Hit } from "./find.js";
import { hitLines } from "./hits.js";
import { outlineOf, rootLine, viewIn } from "./lines.js";
import { sinceLines } from "./since.js";

export type ReadResult = { text: string } | { refusal: ProseRefusal };

/** What to read of a document, and the names its chips point to. `since` is the document that a `since` view compares with. */
export type Reads = { view: Exclude<DocView, { kind: "since" }>; names: DocNames } | { view: Extract<DocView, { kind: "since" }>; names: DocNames; since: Node };

const MOST_HITS = 20;

const depthOf = (tabs: readonly DocTab[], { parent }: DocTab): number => {
  const above = tabs.find(({ id }) => id === parent);
  return above === undefined ? 0 : 1 + depthOf(tabs.filter((tab) => tab !== above), above);
};

const tabLines = ({ tabs }: DocNames): string => tabs.map((tab) => `${"  ".repeat(depthOf(tabs, tab))}@${tab.id} ${tab.name}`).join("\n");

const hitsFor = (blocks: readonly Block[], { quote, names }: { quote: string; names: DocNames }): Hit[] => {
  const hits = find(blocks, quote);
  return hits.length === 0 ? findLabelled(blocks, { quote, names }) : hits;
};

const textOfBlocks = (doc: Node, { view, names }: { view: Exclude<DocView, { kind: "since" | "tabs" }>; names: DocNames }): string => {
  const blocks = blocksOf(doc);
  if (view.kind === "outline" || (view.kind === "document" && blocks.length === 0)) return `${rootLine(doc)}\n${outlineOf(blocks)}`;
  if (view.kind === "document") return `${rootLine(doc)}\n${viewIn(blocks)(blocks)}`;
  if (view.kind === "block") return viewIn(blocks)(partOf(blocks, blockNamed(blocks, view.id)));
  const hits = hitsFor(blocks, { quote: view.text, names });
  return hits.length === 0 ? "Not found." : hitLines(blocks, { hits, most: MOST_HITS });
};

const textNow = (doc: Node, { view, names }: { view: Exclude<DocView, { kind: "since" }>; names: DocNames }): string =>
  view.kind === "tabs" ? tabLines(names) : textOfBlocks(doc, { view, names });

const textFor = (doc: Node, reading: Reads): string => ("since" in reading ? sinceLines(reading.since, doc) : textNow(doc, reading));

/** Reads a document, every block of which has an id. */
export const read = (doc: Node, reading: Reads): ReadResult => {
  const result = orRefusal(() => ({ text: named(textFor(doc, reading), reading.names) }));
  return "refusal" in result ? { refusal: refusalNamed(result.refusal, reading.names) } : result;
};
