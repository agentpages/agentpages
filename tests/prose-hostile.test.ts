import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, doneBy, kept, mergedInto, readText, wordsIn } from "./support/prose-live.ts";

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
