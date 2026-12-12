import { anyDoc, counting, docFrom, withIds } from "./support/prose.ts";
import { expect, test } from "vitest";
import { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";
import * as fc from "fast-check";
import { hashOf, repairIds, schema } from "@agentpages/prose";

const block = (attrs: object): Node => schema.nodes.textblock.create(attrs, schema.text("a"));

const linkTo = (href: unknown): Node => schema.nodes.textblock.create(null, schema.text("a", [schema.mark("link", { href })]));

test("[PROSE-14] blocks are valid in any order and at any depth", () => {
  fc.assert(
    fc.property(anyDoc, (doc) => {
      expect(() => {
        doc.check();
      }).not.toThrow();
    }),
  );
});

test("[PROSE-12] a block that does not say what it is, is a paragraph", () => {
  expect({ ...schema.nodes.textblock.create().attrs }).toStrictEqual({ id: null, depth: 0, kind: "paragraph", level: 1, checked: false, start: null, language: "", align: null, split: null });
  expect({ ...schema.nodes.pending.create().attrs }).toStrictEqual({ id: null, depth: 0, intent: "" });
});

test.each([
  { id: "k3f9a" },
  { depth: 0 },
  { depth: 23 },
  { level: 6 },
  { kind: "quote" },
  { checked: true },
  { start: 0 },
  { start: null },
  { language: "ts" },
])("[PROSE-12] a block can have %j", (attrs) => {
  expect(() => {
    block(attrs).check();
  }).not.toThrow();
});

test.each([
  { id: 1 },
  { depth: -1 },
  { depth: 1.5 },
  { depth: "1" },
  { depth: 24 },
  { depth: null },
  { level: 0 },
  { level: 7 },
  { kind: "callout" },
  { align: "middle" },
  { checked: "yes" },
  { start: -1 },
  { start: "1" },
  { language: 1 },
])("[PROSE-12] a block cannot have %j", (attrs) => {
  expect(() => {
    block(attrs).check();
  }).toThrow(RangeError);
});

test.each(["https://a.io", "http://a.io", "HTTPS://a.io", "mailto:a@b.io", "#k3f9a"])("[PROSE-12] a link can go to %s", (href) => {
  expect(() => {
    linkTo(href).check();
  }).not.toThrow();
});

test.each(["javascript:alert(1)", "xhttps://a.io", "//a.io", "a.io", "https://", "https://a b", "https://a\n", " https://a", 1])("[PROSE-12] a link cannot go to %j", (href) => {
  expect(() => {
    linkTo(href).check();
  }).toThrow(`Not valid: ${String(href)}`);
});

test("[PROSE-12] the end of a link is not in it", () => {
  const doc = schema.node("doc", null, [linkTo("https://a.io")]);

  expect(doc.resolve(2).marks()).toStrictEqual([]);
});

test("[PROSE-7] the hash is eight digits of everything in a block, but its id and where its letters came from", () => {
  const hash = hashOf([block({ id: "a" })]);

  expect(hash).toBe("ef5a4f8d");
  expect(hashOf([block({ id: "b", split: "1.2.3.4" })])).toBe(hash);
  expect(hashOf([block({ depth: 1 })])).not.toBe(hash);
  expect(hashOf([block({ kind: "quote" })])).not.toBe(hash);
  expect(hashOf([schema.nodes.textblock.create()])).not.toBe(hash);
  expect(hashOf([schema.nodes.textblock.create(null, schema.text("a", [schema.mark("bold")]))])).not.toBe(hash);
  expect(hashOf([block({}), block({})])).not.toBe(hash);
  expect(hashOf([schema.nodes.divider.create()])).not.toBe(hashOf([schema.nodes.pending.create({ intent: "" })]));
});

const idsOf = (doc: Node): unknown[] => doc.children.map(({ attrs }): unknown => attrs.id);

test("[PROSE-14] blocks without an id get one, and of two with the same one the second", () => {
  const doc = schema.node("doc", null, [block({ id: "same" }), block({}), block({ id: "same" }), block({ id: "own" })]);
  const transform = new Transform(doc);
  repairIds(transform, counting());

  expect(idsOf(transform.doc)).toStrictEqual(["same", expect.stringMatching(/^[a-z][a-z2-9]{4}$/u), expect.stringMatching(/^[a-z][a-z2-9]{4}$/u), "own"]);
  expect(transform.doc.child(1).attrs.id).not.toBe(transform.doc.child(2).attrs.id);
  expect(transform.mapping.map(4, 1)).toBe(4);
  expect(transform.steps).toHaveLength(2);
});

test("[PROSE-14] an id is not given twice", () => {
  const taken = docFrom("a");
  const first = withIds(schema.node("doc", null, [schema.nodes.divider.create()]), () => 0);
  const random = [0, 0, 0, 0, 0, 0.999, 0.5, 0.5, 0.5, 0.5, 0.999, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5].values();
  const doc = withIds(schema.node("doc", null, [block({ id: idsOf(first)[0] }), block({}), block({})]), () => Number(random.next().value));

  expect(idsOf(taken)).toStrictEqual(["a0"]);
  expect(idsOf(first)).toStrictEqual(["aaaaa"]);
  expect(new Set(idsOf(doc)).size).toBe(3);
  expect(idsOf(withIds(schema.node("doc", null, [block({})]), () => 0.999_999))).toStrictEqual(["z9999"]);
});

test("[PROSE-12] the spaces of a text are kept as they are", () => {
  expect(schema.nodes.textblock.whitespace).toBe("pre");
});
