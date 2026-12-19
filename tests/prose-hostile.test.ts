import { proseModel, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { idBytes, structUpdate, varString, varUint } from "./support/forged.ts";
import { blocksOf, docFrom, doneBy, editedIn, editing, heldIn, idAt, type Kept, kept, markerOf, mergedInto, readings, readText, refusalOf, removeBlock, writtenAs } from "./support/prose-live.ts";
import { NAMES } from "./support/prose.ts";
import { below, seeded } from "./support/random.ts";

const LONG = 200_000;

const longBlock = (text: Y.Text): void => {
  text.insert(0, `${"x".repeat(LONG)} end`);
  text.insertEmbed(text.length, markerOf({ type: "textblock", id: "long1" }));
};

test("[LIVE-3] letters by the hundred thousand that a person removes, or a block of them, merge", () => {
  const [byLetters, byBlock] = [kept(), kept()];
  for (const document of [byLetters, byBlock]) mergedInto(document, doneBy(document, longBlock));
  mergedInto(byLetters, doneBy(byLetters, (text) => { text.delete(0, LONG); }));
  mergedInto(byBlock, doneBy(byBlock, (text) => { removeBlock(text, 0); }));

  expect([blocksOf(byLetters), readText(byBlock)]).toStrictEqual([["end"], expect.stringContaining("no text yet")]);
});

const deepBlock = (depth: number) => (text: Y.Text): void => {
  text.insert(text.length, "deep");
  text.insertEmbed(text.length, markerOf({ type: "textblock", id: "deep1", depth }));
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

const GC = (length: number): number[] => [0, ...varUint(length)];

/** The info of a struct that names the struct on its left, and the content that comes after that. */
const after = ({ client, clock }: Y.ID, [content, ...bytes]: number[]): number[] => [0x80 | (content ?? 0), ...varUint(client), ...varUint(clock), ...bytes];

const storeOf = (document: Kept): number => Math.max(...docFrom(proseModel.state(document)).store.clients.keys());

/** The id of a letter of the first block. */
const letterAt = (document: Kept, at: number): Y.ID => idAt(docFrom(proseModel.state(document)).getText(TEXT), at);

/** Whether an agent and a person can still write, and what they wrote is read from the log and from the state alike. */
const stillWorks = (document: Kept): boolean => {
  editedIn(document, { op: "insert", at: { root: true }, side: "end", content: { markdown: "by an agent" } });
  mergedInto(document, doneBy(document, (text) => { text.insert(0, "By a person: "); }));
  const [log = "", state] = readings(document);
  return log === state && log.includes("By a person: words") && log.includes("by an agent");
};

test("[PROSE-20] an update that writes as the Store, or at a clock that no editor reaches, is refused, and the document stays as it was", () => {
  const document = writtenAs("words");
  const store = storeOf(document);
  const clock = Y.getState(docFrom(proseModel.state(document)).store, store);
  const asStore = docFrom(proseModel.state(document));
  asStore.clientID = store;
  asStore.getText(TEXT).insert(0, "forged ");
  const hostile = [
    structUpdate({ client: store, clock, struct: GC(Number.MAX_SAFE_INTEGER - clock - 5) }),
    structUpdate({ client: 77, clock: 0, struct: GC(2 ** 32 + 1) }),
    structUpdate({ client: 77, clock: 2 ** 32, struct: GC(1) }),
    Uint8Array.from([0, 1, ...varUint(77), 1, 0, ...varUint(2 ** 40)]),
    Y.encodeStateAsUpdate(asStore, Y.encodeStateVector(docFrom(proseModel.state(document)))),
  ];
  const before = readings(document);

  expect(hostile.map((update) => proseModel.merge(document, update).ok)).toStrictEqual([false, false, false, false, false]);
  expect(readings(document)).toStrictEqual(before);
  expect(stillWorks(document)).toBe(true);
});

test("[PROSE-12] a merge that brings bytes, JSON or a value among letters, or attributes of the text, is refused", () => {
  const document = writtenAs("words");
  const letter = letterAt(document, 4);
  const hostile = [
    structUpdate({ client: 77, clock: 0, struct: after(letter, [3, 2, 1, 2]) }),
    structUpdate({ client: 77, clock: 0, struct: after(letter, [2, 1, ...varString("1")]) }),
    structUpdate({ client: 77, clock: 0, struct: after(letter, [8, 1, 120]) }),
    structUpdate({ client: 77, clock: 0, struct: [0x20 | 8, 1, ...varString(TEXT), ...varString("hidden"), 1, 120] }),
    doneBy(document, (text) => { text.setAttribute("color", "red"); }),
  ];
  const refusals = hostile.map((update) => refusalOf(proseModel.merge(document, update)));

  expect(refusals).toStrictEqual(Array.from({ length: 5 }, () => ({ error: "InvalidParams", message: expect.stringContaining("is not one of a document") as unknown })));
  expect(stillWorks(document)).toBe(true);
});

const brought = (document: Kept, entries: Parameters<typeof markerOf>[0]): Uint8Array =>
  doneBy(document, (text) => { text.insertEmbed(text.length, markerOf(entries)); });

test("[PROSE-60] the marks and attributes that only the words of a slide have are refused in a document, each by its name", () => {
  const document = writtenAs("words");
  const updates = [
    ...[{ script: { position: "sub" } }, { look: { css: "color:#ff0000" } }].map((marks) => doneBy(document, (text) => { text.format(0, 2, marks); })),
    brought(document, { type: "textblock", id: "a1", look: "color:#ff0000" }),
    ...[{ look: "color:#ff0000" }, { header: true }, { classes: "a" }].map((attrs) => brought(document, { type: "cell", column: "c1", ...attrs })),
  ];
  const refusals = updates.map((update) => refusalOf(proseModel.merge(document, update)));

  expect(refusals).toStrictEqual(
    ["mark script", "mark look", "attribute look on a textblock", "attribute look on a cell", "attribute header on a cell", "attribute classes on a cell"].map((what) => ({ error: "InvalidParams", message: `The update is not one of a document: A document has no ${what}.` })),
  );
  expect(stillWorks(document)).toBe(true);
});

test("[PROSE-10] a find or a search without a letter is refused", () => {
  const empty = [{ op: "delete", target: { find: "" } }, { op: "delete", target: { find: "  \n" } }].map((op) => refusalOf(proseModel.edit(kept(), editing([op]))));
  const searches = ["", " "].map((text) => refusalOf(proseModel.read(kept(), { view: { kind: "search", text }, names: NAMES })));

  expect([...empty, ...searches]).toStrictEqual(Array.from({ length: 4 }, () => expect.objectContaining({ error: "InvalidParams" }) as unknown));
});

test("[PROSE-12] letters that say they were made right of one letter and left of an earlier one are refused, and the log and the state agree", () => {
  const document = writtenAs("words");
  const [origin, right] = [letterAt(document, 3), letterAt(document, 1)];
  const reversed = structUpdate({ client: 77, clock: 0, struct: [0xc0 | 4, ...varUint(origin.client), ...varUint(origin.clock), ...varUint(right.client), ...varUint(right.clock), ...varString("abc")] });

  expect(refusalOf(proseModel.merge(document, reversed))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("where they say they were not") as unknown });
  expect(stillWorks(document)).toBe(true);
});

const OUT_OF_PLACE = { error: "InvalidParams", message: expect.stringContaining("where they say they were not") as unknown };

test("[PROSE-12] letters that name neighbours with letters between them that their writer had are refused", () => {
  const document = writtenAs("words");
  const right = letterAt(document, 2);
  const skipping = structUpdate({ client: 77, clock: 0, struct: [0x40 | 4, ...varUint(right.client), ...varUint(right.clock), ...varString("abc")] });
  const writer = docFrom(proseModel.state(document));
  writer.clientID = 78;
  const before = Y.encodeStateVector(writer);
  writer.getText(TEXT).insert(4, "uv");
  const own = Y.encodeStateAsUpdate(writer, before);
  const pastOwn = Y.mergeUpdates([own, structUpdate({ client: 78, clock: 2, struct: [0x40 | 4, ...varUint(78), 0, ...varString("xy")] })]);

  expect([skipping, pastOwn].map((update) => refusalOf(proseModel.merge(document, update)))).toStrictEqual([OUT_OF_PLACE, OUT_OF_PLACE]);
  expect(stillWorks(document)).toBe(true);
});

/** A document of one word, the ids of its last letter, its marker and the marker's `language`, and how to forge a struct of client 77. */
const target = () => {
  const document = writtenAs("words");
  const structs = [...docFrom(proseModel.state(document)).store.clients.values()].flat();
  const language = structs.find((struct) => struct instanceof Y.Item && struct.parentSub === "language")?.id ?? Y.createID(0, 0);
  return { document, last: letterAt(document, 4), marker: letterAt(document, 5), language };
};

const SELF = Y.createID(77, 0);

const VALUE = [1, 120];

test.each<[string, (ids: ReturnType<typeof target>) => number[], string]>([
  ["letters after themselves", () => [0x80 | 4, ...idBytes(SELF), ...varString("x")], "it names what its writer made later"],
  ["letters before themselves", () => [0x40 | 4, ...idBytes(SELF), ...varString("x")], "it names what its writer made later"],
  ["letters in what comes after them", () => [4, 0, ...idBytes(Y.createID(77, 3)), ...varString("x")], "it names what its writer made later"],
  ["letters in another root", () => [4, 1, ...varString("other"), ...varString("x")], "a document has no root other"],
  ["letters in another root that are gone", () => [1, 1, ...varString("other"), 1], "a document has no root other"],
  ["letters as an attribute of the text", () => [0x20 | 4, 1, ...varString(TEXT), ...varString("hidden"), ...varString("x")], "no place for it"],
  ["a value between a letter and its marker", ({ last, marker }) => [0xc0 | 8, ...idBytes(last), ...idBytes(marker), ...VALUE], "no place for it"],
  ["a value in a marker without a name", ({ marker }) => [8, 0, ...idBytes(marker), ...VALUE], "no place for it"],
  ["an attribute of a marker made of letters", ({ language }) => [0x80 | 4, ...idBytes(language), ...varString("c")], "no place for it"],
])("[PROSE-12] an update that brings %s is refused, and says why", (_what, ...[struct, why]) => {
  const ids = target();
  const update = structUpdate({ client: 77, clock: 0, struct: struct(ids) });

  expect(refusalOf(proseModel.merge(ids.document, update))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining(why) as unknown });
  expect(stillWorks(ids.document)).toBe(true);
});

/** An update of letters and, right after them, something that Yjs wrote as these bytes. */
const lettersBefore = (last: Y.ID, [kind = 0, ...bytes]: number[]): Uint8Array =>
  Uint8Array.from([1, 2, 77, 0, 0x80 | 4, ...idBytes(last), ...varString("x"), 0x80 | kind, ...idBytes(SELF), ...bytes, 0]);

test.each<[string, number[]]>([
  ["a list", [7, 0]],
  ["a map that says no type", [7, 1]],
  ["a text", [7, 2]],
  ["an XML element", [7, 3, ...varString("p")]],
  ["an XML fragment", [7, 4]],
  ["an XML text", [7, 6]],
  ["an object", [5, ...varString('{"image":"x"}')]],
  ["a document", [9, ...varString("guid"), 118, 0]],
])("[PROSE-12] letters right before %s in the text are refused with it", (_what, bytes) => {
  const { document, last } = target();

  expect(refusalOf(proseModel.merge(document, lettersBefore(last, bytes)))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("is not one of a document") as unknown });
  expect(stillWorks(document)).toBe(true);
});

test("[PROSE-20] the first client of a Store and the clock after the last are refused with the reason, and the last clock is not", () => {
  const { document } = target();
  const outcomes = [
    structUpdate({ client: 2 ** 32, clock: 0, struct: GC(1) }),
    structUpdate({ client: 77, clock: 0, struct: GC(2 ** 32 + 1) }),
    structUpdate({ client: 77, clock: 0, struct: GC(2 ** 32) }),
  ].map((update) => refusalOf(proseModel.merge(document, update)));

  expect(outcomes).toStrictEqual([
    { error: "InvalidParams", message: "It writes as a Store, which no editor does." },
    { error: "InvalidParams", message: "It has a clock beyond 2^32, which no editor reaches." },
    "done",
  ]);
});

test.each<[string, Uint8Array]>([
  ["deletes at a clock no editor reaches", Uint8Array.from([0, 1, ...varUint(77), 1, 0, ...varUint(2 ** 40)])],
  ["writes in another root", structUpdate({ client: 77, clock: 0, struct: [4, 1, ...varString("other"), ...varString("x")] })],
])("[LIVE-3] [PROSE-20] an update that %s is refused before the document is folded with it", (_what, update) => {
  const document = writtenAs("words");
  const held = heldIn(() => {
    expect(proseModel.merge(document, update).ok).toBe(false);
    expect(blocksOf(document)).toStrictEqual(["words"]);
  });

  expect(held).toBe(1);
});

/** An update that deletes ranges of client 77, each a clock and a length. */
const deletes = (...ranges: number[][]): Uint8Array => Uint8Array.from([0, 1, ...varUint(77), ranges.length, ...ranges.flat().flatMap(varUint)]);

test("[PROSE-20] a delete beyond the last clock is refused with the reason, be it one of several, and one up to it as what the document does not hold", () => {
  const document = writtenAs("words");
  const messages = [deletes([0, 2 ** 32 + 1]), deletes([0, 1], [5, 2 ** 32]), deletes([0, 2 ** 32])].map((update) => refusalOf(proseModel.merge(document, update)));
  const far = { error: "InvalidParams", message: "It deletes at a clock beyond 2^32, which no editor reaches." };

  expect(messages).toStrictEqual([far, far, { error: "InvalidParams", message: "The update builds on one that the document does not hold." }]);
});

/** A document whose second block was removed, and the ids of what it has, what it had and what comes next. */
const sweeping = () => {
  const document = writtenAs("words\n\ngone\n\nend");
  const [gone, letters] = [letterAt(document, 10), [0, 4, 5, 6, 11, 14].map((at) => letterAt(document, at))];
  mergedInto(document, doneBy(document, (text) => { removeBlock(text, 1); }));
  const structs = [...docFrom(proseModel.state(document)).store.clients.values()].flat();
  const attributes = structs.filter((struct) => struct instanceof Y.Item && struct.parentSub !== null).map(({ id }) => id);
  return { document, gone, marker: letterAt(document, 5), ids: [...letters, gone, ...attributes, SELF, Y.createID(77, 1)] };
};

/** One content of every kind that Yjs has, as it writes them, and more of those that a document has. */
const CONTENTS: [number, ...number[]][] = [
  [1, 1], [2, 1, ...varString("1")], [3, 1, 1], [4, ...varString("x")], [5, ...varString('{"image":"x"}')],
  [6, ...varString("bold"), ...varString("{}")], [6, ...varString("bold"), ...varString("null")], [6, ...varString("glow"), ...varString("{}")],
  [7, 0], [7, 1], [7, 2], [7, 3, ...varString("p")], [7, 4], [7, 6],
  [8, 1, 120], [8, 1, 126], [8, 1, 125, 1], [8, 1, 119, ...varString("x")], [8, 1, 119, ...varString("divider")], [8, 1, 119, ...varString("1.1.0")], [8, 1, 118, 0],
  [9, ...varString("guid"), 118, 0],
];

const KEYS = ["hidden", "type", "id", "depth", "language", "77.0", "77.1"].map(varString);

const picked = <T>(random: () => number, all: readonly T[]): T[] => all.slice(below(random, all.length)).slice(0, 1);

/** A struct somewhere: in a parent it names, with a key or without, or beside others that it names. */
const anyStruct = (random: () => number, { gone, marker, ids }: ReturnType<typeof sweeping>): number[] => {
  const [kind = 0, ...bytes] = picked(random, CONTENTS).flat();
  const named = picked(random, [marker, gone, SELF, Y.createID(77, 1)]).map((id) => [0].concat(idBytes(id)));
  const root = picked(random, [TEXT, "again", "other"]).map((name) => [1].concat(varString(name)));
  const [parent, key, sides] = [picked(random, [...named, ...root]).flat(), picked(random, KEYS).flat(), [picked(random, ids), picked(random, ids)].map((side) => side.flatMap(idBytes))];
  const places = [[kind, ...parent], [0x20 | kind, ...parent, ...key], [0x80 | kind, ...(sides[0] ?? [])], [0x40 | kind, ...(sides[1] ?? [])], [0xc0 | kind, ...sides.flat()]];
  return [...picked(random, places).flat(), ...bytes];
};

/** What becomes of a document that gets some forged structs, some of them deleted at once: why it refuses them, or how it reads then. */
const swept = (seed: number): string => {
  const random = seeded(seed);
  const made = sweeping();
  const structs = Array.from({ length: 1 + below(random, 3) }, () => anyStruct(random, made));
  const gone = picked(random, [[0], [0], [1, 77, 1, 0, 1], [1, 77, 1, 1, 1], [1, 77, 1, 0, 2]]).flat();
  const verdict = proseModel.merge(made.document, Uint8Array.from([1, structs.length, 77, 0, ...structs.flat(), ...gone]));
  if (!verdict.ok) return "refused";
  made.document.parts.push(...(verdict.value === null ? [] : [verdict.value.update]));
  const [log, state] = readings(made.document);
  const yjs = docFrom(proseModel.state(made.document));
  const hidden = [...yjs.share.keys()].filter((name) => name !== TEXT && name !== "again").length + Object.keys(yjs.getText(TEXT).getAttributes()).length;
  return log === state && hidden === 0 ? "the same" : `${String(seed)}: read otherwise, or ${String(hidden)} hidden`;
};

/** The same, or the seed and the error of one that cannot be read. */
const sweptOr = (seed: number): string => {
  try {
    return swept(seed);
  } catch (error) {
    return `${String(seed)}: ${String(error)}`;
  }
};

test("[PROSE-12] whatever is forged, a document refuses it or reads the same from its state, with nothing hidden", () => {
  const outcomes = new Set(Array.from({ length: 1000 }, (_, seed) => sweptOr(seed)));

  expect(outcomes).toStrictEqual(new Set(["refused", "the same"]));
});
