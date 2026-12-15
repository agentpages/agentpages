import { blockOf, blocksIn, proseModel, readOr, runsIn, sayRedone, TEXT, Unreadable } from "@agentpages/prose";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { idBytes, structUpdate, varString } from "./support/forged.ts";
import { blocksOf, docFrom, doneBy, idAt, idsOf, type Kept, markerOf, mergedInto, readings, readText, refusalOf, removeBlock, writtenAs } from "./support/prose-live.ts";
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

/** Letters that client 77 says it wrote right of one and left of another, the first it ever wrote or later ones. */
const between = ([origin, right]: [Y.ID, Y.ID], clock = 0): Uint8Array =>
  structUpdate({ client: 77, clock, struct: [0xc0 | 4, ...idBytes(origin), ...idBytes(right), ...varString("a")] });

/** An update that puts letters between two that are the other way round, beside other ones. */
const reversed = (document: Kept, update: Uint8Array): Uint8Array => {
  const yjs = docFrom(proseModel.state(document));
  const [origin, right] = [idAt(yjs.getText(TEXT), 2), idAt(yjs.getText(TEXT), 0)];
  return Y.mergeUpdates([update, between([origin, right])]);
};

/** A person who wrote `words` and took back that they removed them, which leaves letters written again. */
const withAgain = (): Kept => {
  const document = writtenAs("# Plan\n\nsome words\n\n---\n\n- one\n- two");
  const yjs = docFrom(proseModel.state(document));
  const [text, before] = [yjs.getText(TEXT), Y.encodeStateVector(yjs)];
  const undo = new Y.UndoManager(text);
  undo.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, { undone: stackItem, rest: [], most: Infinity }); });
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
  const text = new Y.Doc().getText(TEXT);
  vi.spyOn(text, "toDelta").mockReturnValue([{ insert: "a", attributes: { bold: null } }]);

  expect(() => blocksIn(text)).toThrow(new Unreadable("A document has no mark bold."));
});

test("[PROSE-12] a divider that holds letters cannot be read", () => {
  const runs = runsIn(docFrom(proseModel.state(writtenAs("---"))).getText(TEXT));

  expect(() => runs.map(({ marker, start }) => blockOf([{ marker, ops: [{ insert: "a" }], start }]))).toThrow(Unreadable);
});

const OUT_OF_PLACE = { error: "InvalidParams", message: expect.stringContaining("where they say they were not") as unknown };

/** A document in which a letter `b` of a client was written right after the first letter, and then a `y` right after it by someone else. */
const withLetterOf = (client: number): { document: Kept; first: Y.ID; last: Y.ID } => {
  const document = writtenAs("x");
  for (const [writer, letter, at] of [[client, "b", 1], [2, "y", 2]] as const) {
    mergedInto(document, doneBy(document, (text, yjs) => { yjs.clientID = writer; text.insert(at, letter); }));
  }
  const text = docFrom(proseModel.state(document)).getText(TEXT);
  return { document, first: idAt(text, 0), last: idAt(text, 2) };
};

test("[PROSE-12] letters that name one whose writer had another between are refused, be that the last their own writer had of it", () => {
  const { document, first, last } = withLetterOf(50);

  expect(refusalOf(proseModel.merge(document, between([first, last])))).toStrictEqual(OUT_OF_PLACE);
  expect(blocksOf(document)).toStrictEqual(["xby"]);
});

test("[PROSE-12] letters that their own writer wrote between those that new ones name are no fault", () => {
  const { document, first, last } = withLetterOf(77);
  mergedInto(document, between([first, last], 1));

  expect(blocksOf(document)).toStrictEqual([expect.stringMatching(/^x(ab|ba)y$/u)]);
});

test("[PROSE-12] letters at the end that say they were made left of the first ones are refused, though nobody wrote after them", () => {
  const document = writtenAs("words");
  const text = docFrom(proseModel.state(document)).getText(TEXT);

  expect(refusalOf(proseModel.merge(document, between([idAt(text, 5), idAt(text, 0)])))).toStrictEqual(OUT_OF_PLACE);
});

/** A document whose first block was removed, and what Yjs collected of it: an attribute of its marker. */
const withCollected = (): { document: Kept; collected: Y.ID; first: Y.ID } => {
  const document = writtenAs("gone\n\nstays");
  const yjs = docFrom(proseModel.state(document));
  const attribute = [...yjs.store.clients.values()].flat().find((struct) => struct instanceof Y.Item && struct.parentSub === "kind");
  mergedInto(document, doneBy(document, (text) => { removeBlock(text, 0); }));
  return { document, collected: attribute?.id ?? Y.createID(0, 0), first: idAt(docFrom(proseModel.state(document)).getText(TEXT), 0) };
};

test.each<[string, (ids: ReturnType<typeof withCollected>) => [Y.ID, Y.ID]]>([
  ["right of", ({ collected, first }) => [collected, first]],
  ["left of", ({ collected, first }) => [first, collected]],
])("[PROSE-12] of letters that say they were made %s what Yjs has collected nothing stands", (_where, idsOfSides) => {
  const held = withCollected();
  const { document, collected } = held;
  const isCollected = Y.getItem(docFrom(proseModel.state(document)).store, collected) instanceof Y.Item;
  const verdict = refusalOf(proseModel.merge(document, between(idsOfSides(held))));

  expect([isCollected, verdict]).toStrictEqual([false, "done"]);
  mergedInto(document, between(idsOfSides(held)));
  expect(readings(document)).toStrictEqual(readings(withCollected().document));
});
