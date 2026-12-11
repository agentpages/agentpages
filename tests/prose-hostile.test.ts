import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, doneBy, editedIn, kept, mergedInto, readText, wordsIn } from "./support/prose-live.ts";

const LONG = 200_000;

const longBlock = (fragment: Y.XmlFragment): void => {
  const block = new Y.XmlElement("textblock");
  block.setAttribute("id", "long1");
  block.insert(0, [new Y.XmlText(`${"x".repeat(LONG)} end`)]);
  fragment.push([block]);
};

test("[PROSE-13] letters by the hundred thousand that a person removes, or a block of them, merge", () => {
  const [byLetters, byBlock] = [kept(), kept()];
  for (const document of [byLetters, byBlock]) mergedInto(document, doneBy(document, longBlock));
  mergedInto(byLetters, doneBy(byLetters, (fragment) => { wordsIn(fragment, 0).delete(0, LONG); }));
  mergedInto(byBlock, doneBy(byBlock, (fragment) => { fragment.delete(0, 1); }));

  expect([blocksOf(byLetters), readText(byBlock)]).toStrictEqual([["end"], expect.stringContaining("no text yet")]);
});

const deepBlock = (depth: number) => (fragment: Y.XmlFragment): void => {
  const block = new Y.XmlElement("textblock");
  block.setAttribute("id", "deep1");
  block.setAttribute("depth", depth);
  block.insert(0, [new Y.XmlText("deep")]);
  fragment.push([block]);
};

test("[PROSE-12] a block deeper than 23 is refused, and an agent's lists nest no deeper", () => {
  const document = kept();
  const refused = [24, 999_999, 1.5, -1].map((depth) => proseModel.merge(document, doneBy(document, deepBlock(depth))).ok);
  mergedInto(document, doneBy(document, deepBlock(23)));
  const nested = Array.from({ length: 30 }, (_, depth) => `${"  ".repeat(depth)}- item ${String(depth)}`).join("\n");
  editedIn(document, { op: "insert", at: { root: true }, side: "end", content: { markdown: nested } });
  const depths = readText(document, "outline").split("\n").slice(1).map((line) => /^@\w+ \w+ ( *)/u.exec(line)?.[1]?.length);

  expect(refused).toStrictEqual([false, false, false, false]);
  expect(Math.max(...depths.map(Number))).toBe(46);
});
