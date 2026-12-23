import { expect, test } from "vitest";
import * as Y from "yjs";
import { agentDoes, entriesOf, insertAt, invalid, merging, type Open, opened, personPuts, personWrites, readingOf, saying, thing, updateOf } from "./support/things-live.ts";
import { docFrom, MAX_UPDATE_BYTES, refusalOf } from "./support/prose-live.ts";
import { bothAfterBroken, ODD, wrongAfterBroken } from "./support/hostile.ts";
import type { Random } from "./support/random.ts";
import { grouped, SHEETS } from "./support/sheets.ts";

const merged = (sheet: Open<unknown>, update: Uint8Array): unknown => refusalOf(SHEETS.model.merge(sheet, { update, by: { id: "agent" } }));

const WRITES: [string, { put: Record<string, Record<string, unknown>>; refusal: object }][] = [
  ["a root that no sheet has", { put: { words: { a: 1 } }, refusal: invalid("update_form", "There is no root words here. There are: sheet, elements.") }],
  ["a key without a property", { put: { elements: { color: "#112233" } }, refusal: invalid("op_form", 'elements has no entry "color". A key is an id, / and a property, such as k3f9a/place.') }],
  ["a key without an id", { put: { elements: { "/color": "#112233" } }, refusal: invalid("op_form", saying(/no entry "\/color"/u)) }],
  ["a value that may not be", { put: { elements: { "a/color": "red" } }, refusal: invalid("style_value", saying(/^elements a: color is "red", and takes /u)) }],
  ["an attribute of another kind", { put: { elements: { "a/mark": "bar" } }, refusal: invalid("attribute_unknown", saying(/^elements a: There is no mark here/u)) }],
  ["a property that nothing has", { put: { elements: { "n/size": "1px" } }, refusal: invalid("attribute_unknown", saying(/^elements n: There is no size here/u)) }],
  ["a kind that there is not", { put: { elements: { "n/kind": "image" } }, refusal: invalid("attribute_value", "elements n: kind is \"image\", and takes text, group, shape, line.") }],
  ["a kind that is no text", { put: { elements: { "n/kind": 3 } }, refusal: invalid("attribute_value", saying(/^elements n: kind is 3/u)) }],
  ["a kind that is no text for what has one", { put: { elements: { "a/kind": 3 } }, refusal: invalid("attribute_value", saying(/^elements a: kind is 3/u)) }],
  ["something gone that is not", { put: { elements: { "a/gone": false } }, refusal: invalid("attribute_value", "elements a: gone is false, and takes true.") }],
  ["a place without an order", { put: { elements: { "a/place": { parent: "g" } } }, refusal: invalid("attribute_value", saying(/^elements a: place is \{"parent":"g"\}, and takes \{"order"/u)) }],
  ["an order that ends in 0", { put: { elements: { "a/place": { order: "V0" } } }, refusal: invalid("attribute_value", saying(/place is/u)) }],
  ["an order with more than letters and digits", { put: { elements: { "a/place": { order: "b V" } } }, refusal: invalid("attribute_value", saying(/place is/u)) }],
  ["nothing at all", { put: { elements: { "a/gone": undefined } }, refusal: invalid("attribute_value", "elements a: gone is \"undefined\", and takes true.") }],
  ["a place in what is no id", { put: { elements: { "a/place": { parent: "a b", order: "V" } } }, refusal: invalid("attribute_value", saying(/place is/u)) }],
  ["a place with more in it", { put: { elements: { "a/place": { order: "V", x: 1 } } }, refusal: invalid("attribute_value", saying(/place is/u)) }],
  ["a place that is a text", { put: { elements: { "a/place": "V" } }, refusal: invalid("attribute_value", saying(/place is "V"/u)) }],
  ["no place", { put: { elements: { "a/place": null } }, refusal: invalid("attribute_value", saying(/place is null/u)) }],
  ["a value of the sheet that may not be", { put: { sheet: { pinned: "yes" } }, refusal: invalid("attribute_value", 'sheet: pinned is "yes", and takes true.') }],
  ["one that may not be after one that may", { put: { sheet: { background: "#ffffff", pinned: 1 } }, refusal: invalid("attribute_value", "sheet: pinned is 1, and takes true.") }],
  ["a property that no sheet has", { put: { sheet: { tag: "p" } }, refusal: invalid("attribute_unknown", saying(/^sheet: There is no tag here/u)) }],
];

test.each(WRITES)("[THING-10] a merge that brings %s is refused, and says what may be there", (_name, { put, refusal }) => {
  const sheet = grouped();

  expect(merged(sheet, personWrites(sheet, put))).toStrictEqual(refusal);
});

test("[THING-10] what a thing of no known kind has is what any kind may have", () => {
  const sheet = grouped();

  expect(merged(sheet, personPuts(sheet, { "n/tag": "h1", "n/color": "#112233" }))).toBe("done");
});

test.each(ODD)("[THING-10] a merge that brings %s is refused", (_name, write) => {
  const sheet = grouped();
  const update = updateOf(opened(sheet), write);

  expect(merged(sheet, update)).toStrictEqual(invalid("update_form", "The update is not one of this model: it writes something that is no entry of a map with one value."));
});

test("[THING-10] a value that its writer wrote over in the same update does no harm", () => {
  const sheet = grouped();
  const update = updateOf(opened(sheet), (yjs) => {
    yjs.getMap("elements").set("a/color", new Y.Map());
    yjs.getMap("elements").set("a/color", "#112233");
  });

  expect(merged(sheet, update)).toBe("done");
});

/** An update whose client another number takes the place of. */
const asClient = (sheet: Open<unknown>, client: number): Uint8Array =>
  updateOf(opened(sheet), (yjs) => {
    yjs.clientID = client;
    yjs.getMap("elements").set("a/color", "#112233");
  });

test("[THING-11] an update that writes as a Store, is no update, or builds on what the document lacks is refused", () => {
  const sheet = grouped();
  const ahead = opened(sheet);
  updateOf(ahead, (yjs) => { yjs.getMap("elements").set("a/color", "#112233"); });
  const next = updateOf(ahead, (yjs) => { yjs.getMap("elements").set("b/color", "#445566"); });
  const over = updateOf(ahead, (yjs) => { yjs.getMap("elements").set("a/color", "#445566"); });

  expect([merged(sheet, asClient(sheet, 2 ** 32)), merged(sheet, Uint8Array.of(9, 9, 9)), merged(sheet, next), merged(sheet, over)]).toStrictEqual([
    invalid("update_form", "It writes as a Store, which no editor does."),
    invalid("update_form", "The bytes are no Yjs update of version 1."),
    invalid("update_form", "The update builds on one that the document does not hold."),
    invalid("update_form", "The update builds on one that the document does not hold."),
  ]);
  expect(merged(sheet, asClient(sheet, 2 ** 32 - 1))).toBe("done");
});

/** A number as Yjs writes it: seven bits a byte, the lowest first, and all but the last with the eighth set. */
const bytesOf = (value: number): number[] => {
  const digits = value.toString(2).padStart(Math.ceil(value.toString(2).length / 7) * 7, "0").match(/.{7}/gu) ?? [];
  return digits.toReversed().map((bits, at) => Number.parseInt(bits, 2) + (at < digits.length - 1 ? 128 : 0));
};

const FAR = 2 ** 32;

/** An update that only deletes so much of a client. */
const deletes = (clock: number, length: number): Uint8Array => Uint8Array.from([0, 1, 5, 1, ...bytesOf(clock), ...bytesOf(length)]);

/** An update that only says that so much of a client is gone. */
const collected = (length: number): Uint8Array => Uint8Array.from([1, 1, 5, 0, 0, ...bytesOf(length), 0]);

test("[THING-11] an update with a clock or a delete beyond any that an editor reaches is refused", () => {
  const sheet = grouped();

  expect([deletes(FAR - 1, 2), deletes(FAR, 1), collected(FAR + 1), collected(FAR)].map((update) => merged(sheet, update))).toStrictEqual([
    invalid("update_form", "It deletes at a clock beyond 2^32, which no editor reaches."),
    invalid("update_form", "It deletes at a clock beyond 2^32, which no editor reaches."),
    invalid("update_form", "It has a clock beyond 2^32, which no editor reaches."),
    invalid("update_form", saying(/^The update is not one of this model/u)),
  ]);
  expect(merged(sheet, deletes(FAR - 2, 2))).toStrictEqual(invalid("update_form", "The update builds on one that the document does not hold."));
});

const textOf = (text: string): number[] => [text.length, ...Buffer.from(text)];

/** An entry of the client 5 as Yjs writes it: which neighbours and which parent it names, and then that it is true so many times. */
const entry = ([info, ...named]: [number, ...number[]], count = 1): number[] => [info + 8, ...named, count, ...Array.from({ length: count }, () => 120)];

const [LEFT, RIGHT, KEY] = [128, 64, 32];

const ELEMENTS = [1, ...textOf("elements")];

const byClient5 = (...entries: number[][]): Uint8Array => Uint8Array.from([1, entries.length, 5, 0, ...entries.flat(), 0]);

test("[THING-11] an entry that names itself, a later one, one on its right or a parent that is no root, or has two values, is refused", () => {
  const sheet = grouped();
  merging(sheet, asClient(sheet, 7));
  const fine = entry([KEY, ...ELEMENTS, ...textOf("a/pinned")]);
  const odd = [
    [entry([LEFT, 5, 0])],
    [entry([LEFT, 5, 1]), fine],
    [entry([RIGHT, 7, 0])],
    [entry([LEFT + RIGHT, 7, 0, 7, 0])],
    [entry([KEY, 0, 7, 0, ...textOf("a/pinned")])],
    [entry([KEY, ...ELEMENTS, ...textOf("a/pinned")], 2)],
  ];

  expect(odd.map((entries) => merged(sheet, byClient5(...entries)))).toStrictEqual(odd.map(() => invalid("update_form", saying(/^The update is not one of this model/u))));
  expect(merged(sheet, byClient5(fine))).toBe("done");
});

test("[THING-11] an update of what came before and after another, which the document has, merges", () => {
  const sheet = grouped();
  const yjs = opened(sheet);
  const [first, second, third] = [updateOf(yjs, (copy) => { copy.getMap("elements").set("a/top", "1px"); }), updateOf(yjs, (copy) => { copy.getMap("elements").set("a/left", "1px"); }), updateOf(yjs, (copy) => { copy.getMap("elements").set("a/right", "1px"); })];
  merging(sheet, first, second);

  expect(merging(sheet, Y.mergeUpdates([first, third]))).toStrictEqual([[]]);
  expect(entriesOf(sheet, "elements")["a/right"]).toBe("1px");
});

const write = (sheet: Open<unknown>, entries: Record<string, unknown>): Uint8Array =>
  updateOf(opened(sheet), (yjs) => {
    yjs.clientID = 7;
    Object.entries(entries).forEach(([key, value]) => { yjs.getMap("elements").set(key, value); });
  });

test("[THING-11] [LIVE-16] two who write other values as one client are told so, and the same update again changes nothing", () => {
  const sheet = grouped();
  merging(sheet, personPuts(sheet, { "a/color": "#000000" }));
  const first = write(sheet, { "a/color": "#112233" });
  const [value, key, longer] = [write(sheet, { "a/color": "#445566" }), write(sheet, { "b/color": "#112233" }), write(sheet, { "a/color": "#112233", "a/top": "1px" })];
  const writersOf = (update: Uint8Array): readonly string[] => SHEETS.model.writers(sheet, update);
  const before = writersOf(first);
  merging(sheet, first);
  const taken = invalid("writer_taken", "The document has other values where the update has these: two editors write as one Yjs client.");

  expect([before, writersOf(first), writersOf(longer), writersOf(Uint8Array.of(9, 9))]).toStrictEqual([["7"], [], ["7"], []]);
  expect([value, key, longer].map((update) => merged(sheet, update))).toStrictEqual([taken, taken, "done"]);
  expect(merging(sheet, first)).toStrictEqual([undefined]);
});

test("[THING-11] a place in a parent is another value than the same order in none, or than no place", () => {
  const sheet = grouped();
  const [top, inside, none] = [write(sheet, { "a/place": { order: "V" } }), write(sheet, { "a/place": { order: "V", parent: "g" } }), write(sheet, { "a/place": null })];
  merging(sheet, top);

  expect([inside, none].map((update) => merged(sheet, update))).toMatchObject([{ code: "writer_taken" }, { code: "writer_taken" }]);
});

test("[THING-11] the same value under another key, or after another entry, is another entry", () => {
  const sheet = grouped();
  merging(sheet, personPuts(sheet, { "a/top": "1px", "a/left": "1px" }));
  const [fresh, over, other] = [write(sheet, { "a/color": "#112233" }), write(sheet, { "a/top": "2px" }), write(sheet, { "a/left": "2px" })];
  const plain = grouped();
  const [color, background] = [write(plain, { "a/color": "#112233" }), write(plain, { "a/line-color": "#112233" })];
  merging(plain, color);
  merging(sheet, over);

  expect([merged(plain, background), merged(sheet, other), merged(sheet, fresh)]).toMatchObject([{ code: "writer_taken" }, { code: "writer_taken" }, { code: "writer_taken" }]);
});

test("[THING-8] a thing that loses its kind while something is written to it is not there", () => {
  const sheet = grouped();
  const update = updateOf(opened(sheet), (yjs) => {
    yjs.getMap("elements").delete("a/kind");
    yjs.getMap("elements").set("a/color", "#112233");
  });

  expect(merging(sheet, update)).toStrictEqual([[]]);
  expect(Object.keys(readingOf(sheet).hashes)).toStrictEqual(["b", "c", "d", "g"]);
});

test("[THING-11] an update that comes again after its value was written over changes nothing", () => {
  const sheet = grouped();
  const update = write(sheet, { "a/color": "#112233" });
  merging(sheet, update, personPuts(sheet, { "a/color": "#445566" }), personPuts(sheet, { "a/color": "#778899" }));
  const before = entriesOf(sheet, "elements");

  expect(merging(sheet, update)).toStrictEqual([undefined]);
  expect(entriesOf(sheet, "elements")).toStrictEqual(before);
});

/** What a sheet reads as once two people's updates came with bytes changed. */
const afterBroken = (random: Random): string[] => {
  const sheet = grouped();
  const color = personPuts(sheet, { "a/color": "#112233", "n/kind": "text", "n/place": { order: "V", parent: "g" } });
  const place = personPuts(sheet, { "a/color": "#445566", "a/place": { order: "Z" } });
  return bothAfterBroken(sheet, { updates: [color, place], last: (document) => { agentDoes(document, insertAt("elements", thing("last"))); }, random });
};

test("[THING-11] [LIVE-3] an update with bytes changed is refused or merges, and the Store and everyone who has the updates have the same", () => {
  expect(wrongAfterBroken(77, afterBroken)).toStrictEqual({ different: [], stuck: [] });
});

/** What an agent's first edit of a document with a session writes. */
const firstEdit = (session: string): Uint8Array[] => {
  const verdict = SHEETS.model.edit({ session, parts: [] }, { edit: [{ op: "insert", root: "elements", things: [{ kind: "text" }], at: { side: "end" } }], by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES });
  return verdict.ok && verdict.value.change !== null ? [verdict.value.change.update] : [];
};

const idsIn = (updates: Uint8Array[]): string[] => updates.flatMap((update) => Object.keys(SHEETS.read(docFrom(update)).hashes));

test("[THING-11] [LIVE-3] a Store writes as clients that no editor is, the same for the same document, and gives others other ids", () => {
  const [one, again, other] = [firstEdit("s"), firstEdit("s"), firstEdit("t")];

  expect(one).toStrictEqual(again);
  expect(idsIn(one)).not.toStrictEqual(idsIn(other));
  expect([...one, ...other].flatMap((update) => Y.decodeUpdate(update).structs).every(({ id }) => id.client >= FAR)).toBe(true);
});
