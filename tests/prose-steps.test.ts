import { blocksIn, type Difference, differenceOf, schema, stepWritten, TEXT } from "@agentpages/prose";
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

test("[PROSE-19] a letter in a long document costs what its block holds", () => {
  const text = textOf(Array.from({ length: 10_000 }, (_, at) => `paragraph ${String(at)}`));
  const doc = docIn(text);
  const times = Array.from({ length: 9 }, () => {
    const change = new Transform(doc).insert(1, schema.text("x"));
    const start = performance.now();
    written(text, [change, Infinity]);
    return performance.now() - start;
  });

  expect(times.toSorted((one, other) => one - other)[4]).toBeLessThan(5);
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
