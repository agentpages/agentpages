import { blocksIn, type Difference, differenceOf, runsIn, schema, stepWritten, TEXT } from "@agentpages/prose";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { write } from "./support/written.ts";

const textOf = (lines: string[]): Y.Text => {
  const text = new Y.Doc().getText(TEXT);
  write(text, lines);
  return text;
};

const docIn = (text: Y.Text): Node => schema.node("doc", null, blocksIn(text));

/** Writes the steps of a change into a text, in changes of at most so many bytes. */
const written = (text: Y.Text, [change, most]: [Transform, number]): void => {
  change.steps.forEach((step, at) => {
    stepWritten(text, [{ was: change.docs[at] ?? change.doc, now: change.docs[at + 1] ?? change.doc, map: step.getMap() }, { most }]);
  });
};

/** Who wrote each place of a text, and when: what it is to Yjs. */
const itemsOf = (text: Y.Text): string[] =>
  Array.from({ length: text.length }, (_, at) => {
    const { item } = Y.createRelativePositionFromTypeIndex(text, at);
    return `${String(item?.client)}.${String(item?.clock)}`;
  });

/** How many places of the text are in a part of a document: letters, and the ends of blocks. */
const placesIn = (doc: Node, [from, to]: [number, number]): number => {
  let places = doc.textBetween(from, to).length;
  doc.forEach((node, pos) => { places += Number(pos + node.nodeSize > from && pos + node.nodeSize <= to); });
  return places;
};

const LINE = fc.oneof(fc.constant("---"), fc.tuple(fc.constantFrom("", "# ", "- "), fc.string({ unit: fc.constantFrom("a", "b"), maxLength: 4 })).map((parts) => parts.join("")));

const LINES = fc.array(LINE, { minLength: 1, maxLength: 4 });

const PLACES = fc.tuple(fc.nat(30), fc.nat(30));

/** Where two documents differ, or no place of them when they do not. */
const differenceIn = (was: Node, now: Node): Difference => differenceOf(was.content, now.content) ?? { start: 0, was: 0, now: 0 };

/** Two positions of a document, first to last. */
const rangeIn = (doc: Node, places: [number, number]): [number, number] => {
  const [from = 0, to = 0] = places.map((place) => place % (doc.content.size + 1)).toSorted((one, other) => one - other);
  return [from, to];
};

test("[PROSE-19] a step that replaces a range leaves all before and after it what it was to Yjs", () => {
  fc.assert(
    fc.property(fc.tuple(LINES, LINES), fc.tuple(PLACES, PLACES), ([lines, others], [into, out]) => {
      const text = textOf(lines);
      const [doc, other, items] = [docIn(text), docIn(textOf(others)), itemsOf(text)];
      const [from, to] = rangeIn(doc, into);
      const change = new Transform(doc).replace(from, to, other.slice(...rangeIn(other, out)));
      const [first] = change.steps;
      let [start, end] = [doc.content.size, doc.content.size];
      first?.getMap().forEach((was, wasEnd) => { [start, end] = [was, wasEnd]; });
      const [before, after] = [placesIn(doc, [0, start]), placesIn(doc, [end, doc.content.size])];
      written(text, [change, Infinity]);

      expect(docIn(text).toJSON()).toStrictEqual(change.doc.toJSON());
      expect(itemsOf(text).slice(0, before)).toStrictEqual(items.slice(0, before));
      expect(itemsOf(text).slice(text.length - after)).toStrictEqual(items.slice(items.length - after));
    }),
    { numRuns: 2000 },
  );
});

test("[PROSE-19] a replacement that starts and ends with what was there keeps it, and one that changes attributes or marks writes no letter", () => {
  const text = textOf(["one two", "- three"]);
  const items = itemsOf(text);
  written(text, [new Transform(docIn(text)).replaceWith(1, 8, schema.text("ox two")), Infinity]);
  const kept = itemsOf(text);
  const styled = new Transform(docIn(text)).addMark(2, 5, schema.mark("bold")).setNodeAttribute(0, "depth", 2);
  const format = vi.spyOn(Y.Text.prototype, "format");
  written(text, [styled, Infinity]);

  expect(format).toHaveBeenCalledOnce();
  expect(kept).toStrictEqual([items[0], expect.stringMatching(/\d/u), ...items.slice(3)]);
  expect(itemsOf(text)).toStrictEqual(kept);
  expect(docIn(text).toJSON()).toStrictEqual(styled.doc.toJSON());
});

test("[PROSE-19] a letter in a long document is written without reading any block but its own", () => {
  const text = textOf(Array.from({ length: 10_000 }, (_, at) => `paragraph ${String(at)}`));
  const change = new Transform(docIn(text)).insert(1, schema.text("x"));
  const [split, read] = [vi.spyOn(Intl.Segmenter.prototype, "segment"), vi.spyOn(Y.Text.prototype, "toDelta")];
  written(text, [change, Infinity]);
  const [blocks, reads] = [split.mock.calls.flat(), read.mock.calls];
  vi.restoreAllMocks();

  expect(blocks).toStrictEqual(["paragraph 0", "xparagraph 0"]);
  expect(reads).toHaveLength(0);
});

test("[DOC-56] putting what differs in place of what did makes one document the other", () => {
  fc.assert(
    fc.property(LINES, LINES, (lines, others) => {
      const [was, now] = [docIn(textOf(lines)), docIn(textOf(others))];
      const { start, ...end } = differenceIn(was, now);

      expect(Math.min(end.was, end.now)).toBeGreaterThanOrEqual(start);
      expect(was.content.cut(0, start).toJSON()).toStrictEqual(now.content.cut(0, start).toJSON());
      expect(was.content.cut(end.was).toJSON()).toStrictEqual(now.content.cut(end.now).toJSON());
    }),
    { examples: [[["aaa"], ["a"]], [["a"], ["aaa"]]] },
  );
});

test("[LIVE-12] a step is one change when the Store takes it as one, and else as many as it needs", () => {
  const paste = new Transform(docIn(textOf(["ab"]))).replaceWith(2, 2, schema.text("x".repeat(10_000)));
  const changesOf = (most: number): number => {
    const text = textOf(["ab"]);
    const changed = vi.fn<() => void>();
    text.observe(changed);
    written(text, [paste, most]);
    expect(docIn(text).textContent).toBe(paste.doc.textContent);
    return changed.mock.calls.length;
  };

  expect([changesOf(1_000_000), changesOf(15_000)]).toStrictEqual([1, 3]);
});

/** How large the updates are that a change of a text of one letter makes, in changes of at most so many bytes. */
const sizesOf = (change: (doc: Transform) => Transform, most: number): number[] => {
  const text = textOf(["a"]);
  const sizes: number[] = [];
  text.doc?.on("update", (update: Uint8Array) => { sizes.push(update.length); });
  written(text, [change(new Transform(docIn(text))), most]);
  return sizes;
};

test("[LIVE-12] a change of many letters is made in changes of 4,096 of them where more do not fit", () => {
  const counts = [4096, 4097].map((length) => sizesOf((doc) => doc.insert(2, schema.text("b".repeat(length))), 1).length);

  expect(counts).toStrictEqual([1, 2]);
});

const replaced = (doc: Transform): Transform => doc.replaceWith(1, 2, schema.text("b"));

test("[LIVE-12] what fits exactly is one change, where each thing done counts 100 bytes and 3 for each character of its JSON", () => {
  const unmarked = Object.fromEntries(Object.keys(schema.marks).map((mark) => [mark, null]));
  const bytes = 2 * 100 + 3 * JSON.stringify(["b", unmarked]).length;

  expect([bytes - 1, bytes].map((most) => sizesOf(replaced, most).length)).toStrictEqual([2, 1]);
});

/** A text of two blocks after a change of it, and how many changes that took when none may have more than so many bytes. */
const rewritten = (change: (doc: Transform) => Transform, most: number): { text: Y.Text; changes: number } => {
  const text = textOf(["abc", "def"]);
  const changed = vi.fn<() => void>();
  text.observeDeep(changed);
  written(text, [change(new Transform(docIn(text))), most]);
  return { text, changes: changed.mock.calls.length };
};

const bytesOf = (values: readonly unknown[]): number => values.reduce<number>((sum, one) => sum + 100 + 3 * JSON.stringify(one).length, 0);

const attributesIn = (text: Y.Text): unknown[] => runsIn(text).map(({ marker }) => Array.from(marker?.entries() ?? []));

const bold = [schema.mark("bold")];

const style = Object.assign(Object.fromEntries(Object.keys(schema.marks).map((mark): [string, unknown] => [mark, null])), { bold: {} });

const restyled = (doc: Transform): Transform => doc.replaceWith(1, 4, [schema.text("a", bold), schema.text("b"), schema.text("c", bold)]);

test("[LIVE-12] new styles of letters that stay are one change when they fit exactly, and else two", () => {
  const bytes = bytesOf([style, style]);

  expect([bytes - 1, bytes].map((most) => rewritten(restyled, most).changes)).toStrictEqual([2, 1]);
});

const quoted = (doc: Transform): Transform => doc.replaceWith(0, 10, ["abc", "def"].map((letters) => schema.node("textblock", { kind: "quote" }, schema.text(letters))));

test("[LIVE-12] new attributes of blocks that stay are one change when they fit exactly, and else two", () => {
  const bytes = bytesOf(attributesIn(rewritten(quoted, Infinity).text));

  expect([bytes - 1, bytes].map((most) => rewritten(quoted, most).changes)).toStrictEqual([2, 1]);
});

const LOOKS = [{ kind: "paragraph", marks: bold }, { kind: "quote", marks: [] }];

/** The first block has a new style and the second a new kind, in one step. */
const relooked = (doc: Transform): Transform =>
  doc.replaceWith(0, 10, doc.doc.children.map((block, at) => schema.node("textblock", { ...block.attrs, kind: LOOKS[at]?.kind }, schema.text(block.textContent, LOOKS[at]?.marks))));

test("[LIVE-12] a block that stays as it is takes nothing of what fits in one change", () => {
  const bytes = bytesOf([style, ...attributesIn(rewritten(relooked, Infinity).text).slice(1)]);

  expect([bytes - 1, bytes].map((most) => rewritten(relooked, most).changes)).toStrictEqual([2, 1]);
});

test("[LIVE-12] blocks that are too large for one change by what they are, and not by their letters, are made in some that fit", () => {
  const block = schema.node("textblock", { kind: "code", language: "x".repeat(200) });
  const sizes = sizesOf((doc) => doc.insert(3, Array.from({ length: 10 }, () => block)), 2000);

  expect(sizes.length).toBeGreaterThan(1);
  expect(Math.max(...sizes)).toBeLessThan(2000);
});
