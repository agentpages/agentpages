import type { LiveDocument } from "@agentpages/protocol";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, doneBy, noticesOf, wordsIn, writtenAs } from "./support/prose-live.ts";

let made = 0;

const blockOf = (words: string): Y.XmlElement => {
  const block = new Y.XmlElement("textblock");
  made += 1;
  block.setAttribute("id", `made${made}`);
  block.insert(0, [new Y.XmlText(words)]);
  return block;
};

/** A split of the first block as an editor writes it: the words after the split again, in a block of their own. */
const split = (document: LiveDocument, { at, typed = "" }: { at: number; typed?: string }): Uint8Array =>
  doneBy(document, (fragment) => {
    const words = wordsIn(fragment, 0);
    const rest = words.toJSON().slice(at);
    words.delete(at, rest.length);
    fragment.insert(1, [blockOf(typed + rest)]);
  });

test.each([
  { offsets: [4, 4], typed: "", blocks: [["one", "two three", "end"]] },
  { offsets: [4, 8], typed: "", blocks: [["one", "two three", "end"], ["one", "two", "three", "end"]] },
  { offsets: [4, 4], typed: "new ", blocks: [["one", "new", "new two three", "end"]] },
])("[PROSE-19] two people who split a block after $offsets letters leave its words there once", ({ offsets, typed, blocks }) => {
  const document = writtenAs("one two three\n\nend");
  const [first = [], second = []] = noticesOf(document, ...offsets.map((at) => split(document, { at, typed })));

  expect(blocks).toContainEqual(blocksOf(document));
  expect([first, second[0]]).toStrictEqual([[], expect.stringMatching(/^Two people split a block at once\. The words after the split were there twice: ".*three"$/u)]);
});

const adding = (document: LiveDocument, words: string): Uint8Array =>
  doneBy(document, (fragment) => {
    fragment.insert(1, [blockOf(words)]);
  });

test("[PROSE-19] what two people only write alike stays there twice, also when they delete the same words, and so does what one writes twice", () => {
  const document = writtenAs("one two three\n\nend");
  const shorter = (words: string): Uint8Array => doneBy(document, (fragment) => { wordsIn(fragment, 0).delete(3, 4); fragment.insert(1, [blockOf(words)]); });
  const updates = [adding(document, "alike"), adding(document, "alike"), shorter("abc"), shorter("xyz")];
  noticesOf(document, ...updates);
  noticesOf(document, split(document, { at: 3 }), adding(document, "three"));

  expect(blocksOf(document).toSorted()).toStrictEqual(["abc", "alike", "alike", "end", "one", "three", "three", "xyz"]);
});
