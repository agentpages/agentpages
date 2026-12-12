import { expect, test } from "vitest";
import * as Y from "yjs";
import { agentDoes, entriesOf, grouped, invalid, merging, type Open, opened, personPuts, personWrites, readingOf, saying, SLIDES, thing, insertAt, updateOf } from "./support/deck-live.ts";
import { refusalOf } from "./support/prose-live.ts";
import { seeded } from "./support/random.ts";

const merged = (slide: Open<unknown>, update: Uint8Array): unknown => refusalOf(SLIDES.model.merge(slide, update));

const WRITES: [string, { put: Record<string, Record<string, unknown>>; refusal: object }][] = [
  ["a root that no slide has", { put: { words: { a: 1 } }, refusal: invalid("update_form", "There is no root words here. There are: slide, elements.") }],
  ["a key without a property", { put: { elements: { color: "#112233" } }, refusal: invalid("op_form", 'elements has no entry "color". A key is an id, / and a property, such as k3f9a/place.') }],
  ["a key without an id", { put: { elements: { "/color": "#112233" } }, refusal: invalid("op_form", saying(/no entry "\/color"/u)) }],
  ["a value that a look cannot have", { put: { elements: { "a/color": "red" } }, refusal: invalid("style_value", saying(/^elements a: color is "red", and takes /u)) }],
  ["an attribute of another kind", { put: { elements: { "a/mark": "bar" } }, refusal: invalid("attribute_unknown", saying(/^elements a: There is no mark here/u)) }],
  ["a property that nothing has", { put: { elements: { "n/size": "1px" } }, refusal: invalid("attribute_unknown", saying(/^elements n: There is no size here/u)) }],
  ["a kind that there is not", { put: { elements: { "n/kind": "image" } }, refusal: invalid("attribute_value", "elements n: kind is \"image\", and takes text, group, picture, video, shape, line, chart, drawing, frame.") }],
  ["a kind that is no text", { put: { elements: { "n/kind": 3 } }, refusal: invalid("attribute_value", saying(/^elements n: kind is 3/u)) }],
  ["a kind that is no text for what has one", { put: { elements: { "a/kind": 3 } }, refusal: invalid("attribute_value", saying(/^elements a: kind is 3/u)) }],
  ["something gone that is not", { put: { elements: { "a/gone": false } }, refusal: invalid("attribute_value", "elements a: gone is false, and takes true.") }],
  ["a place without an order", { put: { elements: { "a/place": { parent: "g" } } }, refusal: invalid("attribute_value", saying(/^elements a: place is \{"parent":"g"\}, and takes \{"order"/u)) }],
  ["an order that ends in 0", { put: { elements: { "a/place": { order: "V0" } } }, refusal: invalid("attribute_value", saying(/place is/u)) }],
  ["a place in what is no id", { put: { elements: { "a/place": { parent: "a b", order: "V" } } }, refusal: invalid("attribute_value", saying(/place is/u)) }],
  ["a place with more in it", { put: { elements: { "a/place": { order: "V", x: 1 } } }, refusal: invalid("attribute_value", saying(/place is/u)) }],
  ["a place that is a text", { put: { elements: { "a/place": "V" } }, refusal: invalid("attribute_value", saying(/place is "V"/u)) }],
  ["no place", { put: { elements: { "a/place": null } }, refusal: invalid("attribute_value", saying(/place is null/u)) }],
  ["a look of the slide that is none", { put: { slide: { "class/s1": "yes" } }, refusal: invalid("attribute_value", 'slide: class/s1 is "yes", and takes true.') }],
  ["a class that is no id", { put: { slide: { "class/a b": true } }, refusal: invalid("attribute_unknown", saying(/^slide: There is no class\/a b here/u)) }],
];

test.each(WRITES)("[DECK-17] a merge that brings %s is refused, and says what may be there", (_name, { put, refusal }) => {
  const slide = grouped();

  expect(merged(slide, personWrites(slide, put))).toStrictEqual(refusal);
});

test("[DECK-17] what a thing of no known kind has is what any kind may have", () => {
  const slide = grouped();

  expect(merged(slide, personPuts(slide, { "n/mark": "bar", "n/color": "#112233" }))).toBe("done");
});

const ODD: [string, (yjs: Y.Doc) => void][] = [
  ["a map in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Y.Map()); }],
  ["a text in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Y.Text("red")); }],
  ["bytes in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Uint8Array(3)); }],
  ["a document in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Y.Doc()); }],
  ["a map that holds something", (yjs) => { yjs.getMap("elements").set("n/color", new Y.Map([["a", 1]])); }],
  ["a list in place of a map", (yjs) => { yjs.getArray("more").push([1]); }],
];

test.each(ODD)("[DECK-17] a merge that brings %s is refused", (_name, write) => {
  const slide = grouped();
  const update = updateOf(opened(slide), write);

  expect(merged(slide, update)).toStrictEqual(invalid("update_form", "The update is not one of a deck: it writes something that is no entry of a map with one value."));
});

test("[DECK-17] a value that its writer wrote over in the same update does no harm", () => {
  const slide = grouped();
  const update = updateOf(opened(slide), (yjs) => {
    yjs.getMap("elements").set("a/color", new Y.Map());
    yjs.getMap("elements").set("a/color", "#112233");
  });

  expect(merged(slide, update)).toBe("done");
});

/** An update whose client another number takes the place of. */
const asClient = (slide: Open<unknown>, client: number): Uint8Array =>
  updateOf(opened(slide), (yjs) => {
    yjs.clientID = client;
    yjs.getMap("elements").set("a/color", "#112233");
  });

test("[DECK-18] an update that writes as a Store, is no update, or builds on what the document lacks is refused", () => {
  const slide = grouped();
  const ahead = opened(slide);
  updateOf(ahead, (yjs) => { yjs.getMap("elements").set("a/color", "#112233"); });
  const next = updateOf(ahead, (yjs) => { yjs.getMap("elements").set("a/color", "#445566"); });

  expect([merged(slide, asClient(slide, 2 ** 32)), merged(slide, Uint8Array.of(9, 9, 9)), merged(slide, next)]).toStrictEqual([
    invalid("update_form", "It writes as a Store, which no editor does."),
    invalid("update_form", "The bytes are no Yjs update of version 1."),
    invalid("update_form", "The update builds on one that the document does not hold."),
  ]);
  expect(merged(slide, asClient(slide, 2 ** 32 - 1))).toBe("done");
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

test("[DECK-18] an update with a clock or a delete beyond any that an editor reaches is refused", () => {
  const slide = grouped();

  expect([deletes(FAR - 1, 2), deletes(FAR, 1), collected(FAR + 1), collected(3)].map((update) => merged(slide, update))).toStrictEqual([
    invalid("update_form", "It deletes at a clock beyond 2^32, which no editor reaches."),
    invalid("update_form", "It deletes at a clock beyond 2^32, which no editor reaches."),
    invalid("update_form", "It has a clock beyond 2^32, which no editor reaches."),
    invalid("update_form", saying(/^The update is not one of a deck/u)),
  ]);
  expect(merged(slide, deletes(FAR - 2, 2))).toStrictEqual(invalid("update_form", "The update builds on one that the document does not hold."));
});

const write = (slide: Open<unknown>, entries: Record<string, unknown>): Uint8Array =>
  updateOf(opened(slide), (yjs) => {
    yjs.clientID = 7;
    Object.entries(entries).forEach(([key, value]) => { yjs.getMap("elements").set(key, value); });
  });

test("[DECK-18] [LIVE-16] two who write other values as one client are told so, and the same update again changes nothing", () => {
  const slide = grouped();
  const first = write(slide, { "a/color": "#112233" });
  const [value, key, longer] = [write(slide, { "a/color": "#445566" }), write(slide, { "b/color": "#112233" }), write(slide, { "a/color": "#112233", "a/top": "1px" })];
  const writersOf = (update: Uint8Array): readonly string[] => SLIDES.model.writers(slide, update);
  const before = writersOf(first);
  merging(slide, first);
  const taken = invalid("writer_taken", "The document has other values where the update has these: two editors write as one Yjs client.");

  expect([before, writersOf(first), writersOf(longer), writersOf(Uint8Array.of(9, 9))]).toStrictEqual([["7"], [], ["7"], []]);
  expect([value, key, longer].map((update) => merged(slide, update))).toStrictEqual([taken, taken, "done"]);
  expect(merging(slide, first)).toStrictEqual([undefined]);
});

test("[DECK-18] an update that comes again after its value was written over changes nothing", () => {
  const slide = grouped();
  const update = write(slide, { "a/color": "#112233" });
  merging(slide, update, personPuts(slide, { "a/color": "#445566" }), personPuts(slide, { "a/color": "#778899" }));
  const before = entriesOf(slide, "elements");

  expect(merging(slide, update)).toStrictEqual([undefined]);
  expect(entriesOf(slide, "elements")).toStrictEqual(before);
});

/** An update with some bytes of it changed. */
const broken = (update: Uint8Array, random: () => number): Uint8Array => {
  const changes = new Map(Array.from({ length: 1 + Math.floor(random() * 3) }, () => [Math.floor(random() * update.length), Math.floor(random() * 256)]));
  return update.map((byte, at) => changes.get(at) ?? byte);
};

const updatesOf = (verdict: ReturnType<typeof SLIDES.model.merge>): Uint8Array[] => (verdict.ok && verdict.value !== null ? [verdict.value.update] : []);

/** What a slide reads as once two people's updates came with bytes changed: to the Store, and to whoever has what it sent. */
const afterBroken = (random: () => number): unknown[] => {
  const slide = grouped();
  const color = personPuts(slide, { "a/color": "#112233", "n/kind": "text", "n/place": { order: "V", parent: "g" } });
  const place = personPuts(slide, { "a/color": "#445566", "a/place": { order: "Z" } });
  for (const update of [color, place]) slide.parts.push(...updatesOf(SLIDES.model.merge(slide, broken(update, random))));
  agentDoes(slide, insertAt("elements", thing("last")));
  const other = new Y.Doc();
  slide.parts.forEach((part) => { Y.applyUpdate(other, part); });
  return [readingOf(slide), SLIDES.read(other)].map((reading) => JSON.stringify(reading));
};

test("[DECK-18] [LIVE-3] an update with bytes changed is refused or merges, and the Store and everyone who has the updates have the same", () => {
  const random = seeded(77);
  const ends = Array.from({ length: 200 }, () => afterBroken(random));

  expect(ends.filter(([stored, held]) => stored !== held)).toStrictEqual([]);
  expect(ends.filter(([stored]) => !String(stored).includes('"last"'))).toStrictEqual([]);
});
