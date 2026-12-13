import { blockOf, blocksIn, proseModel, readOr, runsIn, sayRedone, TEXT, Unreadable } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, doneBy, idsOf, type Kept, markerOf, mergedInto, readText, refusalOf, writtenAs } from "./support/prose-live.ts";
import { below, type Random, seeded } from "./support/random.ts";

const REFUSED = { error: "InvalidParams", message: expect.stringContaining("is not one of a document") as unknown };

const anew = (document: Kept): Kept => ({ session: `${document.session}, read anew`, parts: document.parts });

test.each(["type", "kind"])("[PROSE-12] a merge that makes the `%s` of a marker one no block has is refused", (name) => {
  const document = writtenAs("one\n\ntwo");
  const update = doneBy(document, (text) => { runsIn(text)[0]?.marker?.set(name, "chart"); });

  expect(refusalOf(proseModel.merge(document, update))).toStrictEqual(REFUSED);
});

test.each<[string, (text: Y.Text) => void]>([
  ["no block chart", (text) => { text.insertEmbed(0, markerOf({ type: "chart" })); }],
  ["no block doc", (text) => { text.insertEmbed(0, markerOf({ type: "doc" })); }],
  ["no block divider", (text) => { text.insertEmbed(0, markerOf({ type: ["divider"] })); }],
  ["no block 7", (text) => { text.insertEmbed(0, markerOf({ type: 7 })); }],
  ["no attribute size on a textblock", (text) => { runsIn(text)[0]?.marker?.set("size", 3); }],
  ["no mark glow", (text) => { text.format(0, 2, { glow: {} }); }],
  ["no mark bold", (text) => { text.format(0, 2, { bold: true }); }],
  ["no mark bold", (text) => { text.format(0, 2, { bold: [] }); }],
])("[PROSE-12] what a document has not is named in the refusal of the merge that brings it: %s", (what, act) => {
  const document = writtenAs("one\n\ntwo");

  expect(refusalOf(proseModel.merge(document, doneBy(document, act)))).toStrictEqual({ error: "InvalidParams", message: `The update is not one of a document: A document has ${what}.` });
});

test.each<[string, (text: Y.Text, yjs: Y.Doc) => void]>([
  ["a list among letters", (text) => { text.insertEmbed(1, new Y.Array()); }],
  ["a text among letters", (text) => { text.insertEmbed(1, new Y.Text("x")); }],
  ["an XML element among letters", (text) => { text.insertEmbed(1, new Y.XmlElement("p")); }],
  ["an object among letters", (text) => { text.insertEmbed(1, { image: "x" }); }],
  ["an attribute of the text that is a map", (text) => { text.setAttribute("color", new Y.Map()); }],
  ["a map in a marker", (text) => { runsIn(text)[0]?.marker?.set("kind", new Y.Map([["a", 1]])); }],
  ["bytes in a marker", (text) => { runsIn(text)[0]?.marker?.set("kind", new Uint8Array([1])); }],
  ["a map among what is written again", (_, yjs) => { yjs.getMap("again").set("1.2", new Y.Map()); }],
])("[PROSE-12] a merge that puts something where a document has no place for it is refused: %s", (_what, act) => {
  const document = writtenAs("one\n\ntwo");

  expect(refusalOf(proseModel.merge(document, doneBy(document, act)))).toStrictEqual(REFUSED);
  expect(blocksOf(document)).toStrictEqual(["one", "two"]);
});

test("[PROSE-12] a merge that deletes the `type` of a marker is refused, and one that deletes it with its marker is not", () => {
  const document = writtenAs("one\n\ntwo");
  const [bare, gone] = [
    doneBy(document, (text) => { runsIn(text)[0]?.marker?.delete("type"); }),
    doneBy(document, (text) => { runsIn(text)[0]?.marker?.delete("type"); text.delete(0, 4); }),
  ];

  expect(refusalOf(proseModel.merge(document, bare))).toStrictEqual(REFUSED);
  expect(refusalOf(proseModel.merge(document, gone))).toBe("done");
  expect(blocksOf(document)).toStrictEqual(["one", "two"]);
});

test("[PROSE-12] letters right before a marker whose `type` the same update deletes, or makes one no block has, are refused with it", () => {
  const document = writtenAs("one\n\ntwo");
  const updates = [
    doneBy(document, (text) => { text.insert(3, "x"); runsIn(text)[0]?.marker?.delete("type"); }),
    doneBy(document, (text) => { text.insert(3, "x"); runsIn(text)[0]?.marker?.set("type", ["divider"]); }),
  ];

  expect(updates.map((update) => refusalOf(proseModel.merge(document, update)))).toStrictEqual([REFUSED, REFUSED]);
  expect(blocksOf(document)).toStrictEqual(["one", "two"]);
});

test("[PROSE-14] a block whose id a person deletes gets another one, with a notice", () => {
  const document = writtenAs("one\n\ntwo");
  const [first, second] = idsOf(document);
  const change = mergedInto(document, doneBy(document, (text) => { runsIn(text)[0]?.marker?.delete("id"); }));

  expect(idsOf(document)).toStrictEqual([expect.stringMatching(/^[a-z][a-z2-9]{4}$/u), second]);
  expect(idsOf(document)).not.toContain(first);
  expect(change?.notices).toStrictEqual(["Blocks without an id of their own got one: 1."]);
});

/** What a person does, or does what no document has. */
const GOOD: ((text: Y.Text, random: Random) => void)[] = [
  (text, random) => { text.insert(below(random, text.length), "xyz"); },
  (text, random) => { text.delete(below(random, text.length - 3), 2); },
  (text, random) => { text.insertEmbed(below(random, text.length), markerOf({ type: "textblock", kind: "heading" })); },
  (text, random) => { runsIn(text)[below(random, runsIn(text).length)]?.marker?.set("depth", below(random, 20)); },
  (text, random) => { text.insert(below(random, text.length), "bold", { bold: {} }); },
];

const BAD: ((text: Y.Text, yjs: Y.Doc) => void)[] = [
  (text) => { text.insertEmbed(1, { image: "x" }); },
  (text) => { text.insertEmbed(1, markerOf({ type: "chart" })); },
  (text) => { runsIn(text).at(-1)?.marker?.delete("type"); },
  (text) => { runsIn(text).at(-1)?.marker?.set("depth", 99); },
  (text) => { text.format(0, 2, { link: { href: "javascript:alert(1)" } }); },
  (text) => { text.setAttribute("color", "red"); },
  (_, yjs) => { yjs.getMap("again").set("1.2", "x"); },
  (_, yjs) => { yjs.getMap("again").clear(); },
];

const idAt = (text: Y.Text, at: number): Y.ID => Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0);

/** An update that puts letters between two that are the other way round, beside other ones. */
const reversed = (document: Kept, update: Uint8Array): Uint8Array => {
  const yjs = docFrom(proseModel.state(document));
  const [origin, right] = [idAt(yjs.getText(TEXT), 2), idAt(yjs.getText(TEXT), 0)];
  const number = (value: number): number[] => (value < 0x80 ? [value] : [0x80 | value % 0x80, ...number(Math.floor(value / 0x80))]);
  const ids = [origin.client, origin.clock, right.client, right.clock].flatMap(number);
  return Y.mergeUpdates([update, Uint8Array.from([1, 1, 77, 0, 0xc0 | 4, ...ids, 1, 120, 0])]);
};

/** A person who wrote `words` and took back that they removed them, which leaves letters written again. */
const withAgain = (): Kept => {
  const document = writtenAs("# Plan\n\nsome words\n\n---\n\n- one\n- two");
  const yjs = docFrom(proseModel.state(document));
  const [text, before] = [yjs.getText(TEXT), Y.encodeStateVector(yjs)];
  const undo = new Y.UndoManager(text);
  undo.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, stackItem); });
  text.delete(5, 4);
  undo.undo();
  mergedInto(document, Y.encodeStateAsUpdate(yjs, before));
  return document;
};

test("[LIVE-5] a document that refused updates goes on as one that never got them", () => {
  const random = seeded(7);
  const document = withAgain();
  const verdicts = Array.from({ length: 400 }, () => {
    const bad = doneBy(document, (text, yjs) => {
      GOOD[below(random, GOOD.length)]?.(text, random);
      BAD[below(random, BAD.length)]?.(text, yjs);
    });
    const good = doneBy(document, (text) => { GOOD[below(random, GOOD.length)]?.(text, random); });
    const refused = [bad, reversed(document, good)].map((update) => proseModel.merge(document, update).ok);
    mergedInto(document, good);
    return refused;
  });

  expect(new Set(verdicts.flat())).toStrictEqual(new Set([false]));
  expect(readText(document)).toBe(readText(anew(document)));
  expect(proseModel.state(document)).toStrictEqual(proseModel.state(anew(document)));
});

/** Types two letters first, and says that nine from the first of them on are the nine that were first. */
const sayNine = (text: Y.Text, yjs: Y.Doc): void => {
  const other = idAt(text, 0);
  text.insert(0, "mo");
  const own = idAt(text, 0);
  yjs.getMap("again").set(`${String(own.client)}.${String(own.clock)}`, `9.${String(other.client)}.${String(other.clock)}`);
};

test("[PROSE-26] an update that says more letters are written again than their writer wrote is refused, however many the document has", () => {
  const document = writtenAs("more than nine letters");

  expect(refusalOf(proseModel.merge(document, doneBy(document, sayNine)))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("letters written again") as unknown });
  expect(blocksOf(document)).toStrictEqual(["more than nine letters"]);
});

const failing = (error: Error) => () => {
  throw error;
};

test("[PROSE-12] a read gives why something cannot be read, and throws what is a fault of its own", () => {
  const cannot = new Unreadable("A document has no block chart.");

  expect([readOr(() => "read"), readOr(failing(cannot))]).toStrictEqual(["read", cannot]);
  expect(() => readOr(failing(new TypeError("ours")))).toThrow(new TypeError("ours"));
});

test("[PROSE-12] a mark that is null where its attributes belong cannot be read", () => {
  const text = { toDelta: () => [{ insert: "a", attributes: { bold: null } }] };

  expect(() => blocksIn(text)).toThrow(new Unreadable("A document has no mark bold."));
});

test("[PROSE-12] a divider that holds letters cannot be read", () => {
  const runs = runsIn(docFrom(proseModel.state(writtenAs("---"))).getText(TEXT));

  expect(() => runs.map(({ marker, start }) => blockOf({ marker, ops: [{ insert: "a" }], start }))).toThrow(Unreadable);
});
