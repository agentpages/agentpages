import { type Carried, FRAGMENT, proseModel, splitOf } from "@agentpages/prose";
import type { LiveDocument } from "@agentpages/protocol";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, doneBy, mergedInto, noticesOf, wordsIn, writtenAs } from "./support/prose-live.ts";

let made = 0;

const blockOf = (words: string): Y.XmlElement => {
  const block = new Y.XmlElement("textblock");
  made += 1;
  block.setAttribute("id", `made${String(made)}`);
  block.insert(0, [new Y.XmlText(words)]);
  return block;
};

const idsIn = (text: Y.XmlText, [from, to]: [number, number]): Y.ID[] =>
  Array.from({ length: to - from }, (_, at) => Y.createRelativePositionFromTypeIndex(text, from + at).item ?? Y.createID(0, 0));

/** Runs of letters that follow each other, as an editor writes them in `split`. */
const carriedOf = (originals: readonly Y.ID[], copies: readonly Y.ID[]): Carried[] => {
  const runs: Carried[] = [];
  for (const [at, { client, clock }] of originals.entries()) {
    const copy = copies[at]?.clock ?? 0;
    const last = runs.at(-1);
    if (last?.client === client && last.clock + last.length === clock && last.copy + last.length === copy) last.length += 1;
    else runs.push({ client, clock, copy, length: 1 });
  }
  return runs;
};

interface Splitting {
  at: number;
  /** The block to split. */
  block?: number;
  /** What is typed at the start of the new block. */
  typed?: string;
  /** Where the letters it carries came from first, when they are copies themselves. */
  first?: readonly Y.ID[];
}

/** A split as an editor writes it: the words after the split copied into a block of their own, which says where they came from. */
const split = (document: LiveDocument, { at, block = 0, typed = "", first }: Splitting): Uint8Array =>
  doneBy(document, (fragment) => {
    const words = wordsIn(fragment, block);
    const originals = idsIn(words, [at, words.length]);
    const carrier = blockOf(words.toJSON().slice(at));
    words.delete(at, originals.length);
    fragment.insert(block + 1, [carrier]);
    carrier.setAttribute("split", splitOf(carriedOf(first ?? originals, idsIn(wordsIn(fragment, block + 1), [0, originals.length]))));
    wordsIn(fragment, block + 1).insert(0, typed);
  });

const wordsOf = (document: LiveDocument): string[] => blocksOf(document).join(" ").split(" ").filter(Boolean).toSorted();

test("[PROSE-19] two people who split a block at one place leave its words there once, with a notice", () => {
  const document = writtenAs("one two three\n\nend");
  const notices = noticesOf(document, split(document, { at: 4 }), split(document, { at: 4 }));

  expect(blocksOf(document)).toStrictEqual(["one", "two three", "end"]);
  expect(notices).toStrictEqual([[], [expect.stringMatching(/^Two people moved the same words at once, as when both split a block\. They are left once: "two three"$/u)]]);
});

test("[PROSE-19] two people who split a block at two places leave its words once, in their order", () => {
  const document = writtenAs("one two three\n\nend");
  noticesOf(document, split(document, { at: 4 }), split(document, { at: 8 }));

  expect([["one", "two", "three", "end"], ["one", "two three", "end"]]).toContainEqual(blocksOf(document));
});

test("[PROSE-19] what two people type into the words they split off stays, and the words once", () => {
  const document = writtenAs("one two three\n\nend");
  noticesOf(document, split(document, { at: 4, typed: "first " }), split(document, { at: 4, typed: "second " }));

  expect(wordsOf(document)).toStrictEqual(["end", "first", "one", "second", "three", "two"]);
});

test("[PROSE-19] three people who split one block, one of whom splits again what they split off, leave every word once", () => {
  const document = writtenAs("one two three four\n\nend");
  const first = idsIn(wordsIn(docFrom(proseModel.state(document)).getXmlFragment(FRAGMENT), 0), [8, 18]);
  const [early, other, third] = [split(document, { at: 4 }), split(document, { at: 8 }), split(document, { at: 4 })];
  mergedInto(document, early);
  noticesOf(document, split(document, { block: 1, at: 4, first }), other, third);

  expect(wordsOf(document)).toStrictEqual(["end", "four", "one", "three", "two"]);
});

test("[PROSE-19] what people only write alike, or delete alike before each starts a block, all stays", () => {
  const document = writtenAs("I like it.\n\nend");
  const ending = (words: string): Uint8Array =>
    doneBy(document, (fragment) => {
      const text = wordsIn(fragment, 0);
      text.delete(text.length - 1, 1);
      fragment.insert(1, [blockOf(words)]);
    });
  noticesOf(document, ending("Version 2.0 costs $1.50 today."), ending("See section 3."), ending("alike"), ending("alike"));

  expect(blocksOf(document).toSorted()).toStrictEqual(["I like it", "See section 3.", "Version 2.0 costs $1.50 today.", "alike", "alike", "end"]);
});

test("[PROSE-19] a block that says it carried letters that it does not hold changes nothing", () => {
  const document = writtenAs("one two three\n\nend");
  mergedInto(document, split(document, { at: 4 }));
  const said = docFrom(proseModel.state(document)).getXmlFragment(FRAGMENT).toJSON().match(/split="([^"]+)"/u)?.[1];
  const claims = doneBy(document, (fragment) => {
    const forged = blockOf("other");
    fragment.push([forged]);
    forged.setAttribute("split", String(said));
  });
  mergedInto(document, claims);

  expect(blocksOf(document)).toStrictEqual(["one", "two three", "end", "other"]);
});

/** How much merging so many splits of one block at once makes Yjs read. */
const workOf = (count: number): number => {
  const document = writtenAs(`one two three\n\n${Array.from({ length: count }, (_, at) => `block ${String(at)}`).join("\n\n")}`);
  const update = Y.mergeUpdates(Array.from({ length: count }, () => split(document, { at: 4 })));
  const reads = [vi.spyOn(Y.XmlElement.prototype, "getAttribute"), vi.spyOn(Y.XmlText.prototype, "toDelta"), vi.spyOn(Y.XmlFragment.prototype, "toArray")];
  mergedInto(document, update);
  const work = reads.reduce((sum, read) => sum + read.mock.calls.length, 0);
  for (const read of reads) read.mockRestore();
  return work;
};

test("[PROSE-19] the work of an update that brings many splits of one block grows as they do, not as their pairs", () => {
  const [small, large] = [workOf(300), workOf(600)];

  expect(large / small).toBeLessThan(2.3);
});
