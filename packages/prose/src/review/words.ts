import type { DocNames } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { labelOf } from "../markdown/naming.js";
import { isChip } from "../model/chips.js";
import { isKind } from "../model/places.js";
import { schema } from "../model/schema.js";
import { chartOf } from "../visuals/chart.js";
import { threadsOf } from "./marks.js";

/** Some letters of a node as a person reads them, with each chip under the name it points to now. */
export const lettersRead = (node: Node, { from, to, names }: { from: number; to: number; names: Omit<DocNames, "me"> }): string =>
  node.textBetween(from, to, " ", (leaf) => (isChip(leaf) ? labelOf(leaf, { ...names, me: "" }) : ""));

const titleOf = (chart: Node): string | undefined => {
  const read = chartOf(chart.textContent);
  return "ok" in read ? read.ok.spec.title : undefined;
};

const namedAs = (node: Node): string | undefined => {
  if (node.type.name === schema.nodes.picture.name) return [node.attrs.caption, node.attrs.alt].map(String).find((words) => words.trim() !== "");
  return isKind(node, "code") && node.attrs.language === "chart" ? titleOf(node) : undefined;
};

/** What a block or a cell is called: all its words, or the name of what it shows. */
export const wholeRead = (node: Node, names: Omit<DocNames, "me">): string => namedAs(node) ?? lettersRead(node, { from: 0, to: node.content.size, names });

/** The words that carry each thread, block by block. A thread on a cell or a block has all that is in it. */
export const wordsRead = (doc: Node, names: DocNames): Record<string, string> => {
  const words = new Map<string, string[]>();
  doc.descendants((node) => {
    if (node.isInline) return;
    const here = new Map(threadsOf(node).map((thread) => [thread, wholeRead(node, names)]));
    node.forEach((letters, from) => {
      for (const thread of letters.isInline ? threadsOf(letters) : []) here.set(thread, (here.get(thread) ?? "") + lettersRead(node, { from, to: from + letters.nodeSize, names }));
    });
    for (const [thread, text] of here) words.set(thread, [...(words.get(thread) ?? []), text]);
  });
  return Object.fromEntries([...words].map(([thread, texts]) => [thread, texts.join(" … ")]));
};
