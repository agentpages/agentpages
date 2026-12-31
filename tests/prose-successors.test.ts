import { parseMarkdown, printMarkdown, rewritten, schema } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";

const blocksOf = (markdown: string): Node[] => parseMarkdown(markdown).blocks;

const idsOf = (doc: Node): string[] => doc.children.map(({ attrs }) => String(attrs.id));

/** A document of some Markdown rewritten as other Markdown: its Markdown, and the ids of its blocks before and after. */
const rewrittenAs = ([was, now]: [string, string]): [string, string[], string[]] => {
  let drawn = 0;
  const random = (): number => (drawn = (drawn + 0.381_966) % 1);
  const doc = rewritten(schema.topNodeType.create(null, []), { blocks: blocksOf(was), random });
  const done = rewritten(doc, { blocks: blocksOf(now), random });
  return [printMarkdown(done.children), idsOf(doc), idsOf(done)];
};

test.each([
  ["a table", "| a | b |\n|---|---|\n| c | d |", "hello"],
  ["a paragraph", "hello", "| a | b |\n|---|---|\n| c | d |"],
  ["a paragraph of one line", "x", "| a |\n|---|"],
])("[PROSE-18] a block written in the place of %s, of another kind, is what was written, under the id of the block it replaces", (...[, was, now]) => {
  const [markdown, before, after] = rewrittenAs([was, now]);

  expect([markdown.trim(), after]).toStrictEqual([now, before]);
});
