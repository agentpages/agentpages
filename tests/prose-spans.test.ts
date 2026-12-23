import { blocksIn, proseModel, schema, spansOf, TEXT } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { expect, test } from "vitest";
import { writeEdit } from "./support/body.ts";
import { asking, docFrom, doneBy, editedIn, idsOf, type Kept, linesOf, markerOf, mergedInto, merging, personAt, readText, refusalOf, save, typedIn, worked, writtenAs } from "./support/prose-live.ts";
import { seeded } from "./support/random.ts";
import { runAt } from "./support/runs.ts";

const HERE = "https://a.io";

const THERE = "https://b.io";

const entriesIn = (document: Kept): unknown[] => [...spansOf(docFrom(proseModel.state(document))).values()];

/** A change of the spans of a document. Its letters are all of one client, and the first of them at a clock. */
const spanning = (document: Kept, write: (...said: [spans: Y.Map<unknown>, client: string, clock: number]) => void): Uint8Array =>
  doneBy(document, (text, yjs) => {
    const { item } = Y.createRelativePositionFromTypeIndex(text, 0);
    write(spansOf(yjs), String(item?.client), Number(item?.clock));
  });

const linked = (find: string, link: string | false): DocOp => ({ op: "format", target: { find }, link });

test("[PROSE-34] a link is an entry that names its letters, and no attribute of them", () => {
  const document = writtenAs(`one [two](${HERE}) three`);

  expect(JSON.stringify(entriesIn(document))).toMatch(/^\[\{"kind":"link","href":"https:\/\/a\.io","runs":"\d+\.\d+\.3"\}\]$/u);
  expect(linesOf(document)).toStrictEqual([`one [two](${HERE}) three`]);
  expect(refusalOf(merging(document, doneBy(document, (text) => { text.format(0, 3, { link: { href: HERE } }); })))).toMatchObject({ error: "InvalidParams" });
});

test.each<[string, (client: string) => unknown]>([
  ["no object", (client) => `${client}.0.1`],
  ["a kind that is none", (client) => ({ kind: "mood", runs: `${client}.0.1` })],
  ["a kind in a list", (client) => ({ kind: ["link"], href: HERE, runs: `${client}.0.1` })],
  ["the kind of an attribute", (client) => ({ kind: "bold", runs: `${client}.0.1` })],
  ["a field missing", (client) => ({ kind: "link", runs: `${client}.0.1` })],
  ["a field more", (client) => ({ kind: "link", href: HERE, size: 1, runs: `${client}.0.1` })],
  ["a link to a script", (client) => ({ kind: "link", href: "javascript:alert(1)", runs: `${client}.0.1` })],
  ["no runs", () => ({ kind: "link", href: HERE })],
  ["an empty run", (client) => ({ kind: "link", href: HERE, runs: `${client}.0.0` })],
  ["runs in a list", (client) => ({ kind: "link", href: HERE, runs: [`${client}.0.1`, `${client}.2.1`] })],
  ["letters there never were", (client) => ({ kind: "link", href: HERE, runs: `${client}.0.9999` })],
  ["a suggestion of no id", (client) => ({ kind: "ins", s: "no", by: "agent", runs: `${client}.0.1` })],
  ["a suggestion of an id longer than five", (client) => ({ kind: "ins", s: "sugg12", by: "agent", runs: `${client}.0.1` })],
  ["a `set` of the spans of a block", (client) => ({ kind: "set", s: "sugg1", by: "agent", to: { spans: null }, runs: `${client}.3.1` })],
  ["a `set` to a list", (client) => ({ kind: "set", s: "sugg1", by: "agent", to: [], runs: `${client}.3.1` })],
  ["a `set` to what no block has", (client) => ({ kind: "set", s: "sugg1", by: "agent", to: { size: 1 }, runs: `${client}.3.1` })],
  ["a `set` to what a block has and what none has", (client) => ({ kind: "set", s: "sugg1", by: "agent", to: { kind: "heading", size: 1 }, runs: `${client}.3.1` })],
  ["a `set` of an id", (client) => ({ kind: "set", s: "sugg1", by: "agent", to: { id: "a0" }, runs: `${client}.3.1` })],
  ["a `set` to a wrong value", (client) => ({ kind: "set", s: "sugg1", by: "agent", to: { kind: "poem" }, runs: `${client}.3.1` })],
  ["an `over` that is neither `true` nor `gone`", (client) => ({ kind: "link", href: HERE, over: "yes", runs: `${client}.0.1` })],
])("[PROSE-34] a span with %s is refused", (...[, entryFor]) => {
  const document = writtenAs("one");

  expect(refusalOf(merging(document, spanning(document, (spans, client) => { spans.set("a", entryFor(client)); })))).toMatchObject({ error: "InvalidParams" });
});

test("[PROSE-34] the refusal of an entry with an `over` that is neither `true` nor `gone` names it", () => {
  const document = writtenAs("one");
  const update = spanning(document, (spans, client) => { spans.set("a", { kind: "link", href: HERE, over: 5, runs: `${client}.0.1` }); });

  expect(refusalOf(merging(document, update))).toStrictEqual({ error: "InvalidParams", message: "The update is not one of a document: A document has no over 5." });
});

test("[PROSE-34] a thread said twice of a marker is on it once, a deletion proposed of two blocks is on both, and a link said `gone` is on no letter", () => {
  const document = writtenAs("one\n\ntwo");
  const yjs = docFrom(proseModel.state(document));
  Y.applyUpdate(yjs, doneBy(document, (text, own) => {
    spansOf(own).set("a", { kind: "comment", thread: "t1", runs: runAt(text, 3) });
    spansOf(own).set("b", { kind: "comment", thread: "t1", runs: runAt(text, 3) });
    spansOf(own).set("c", { kind: "link", href: HERE, over: "gone", runs: runAt(text, 2) });
    spansOf(own).set("d", { kind: "del", s: "sugg1", by: "agent", runs: `${runAt(text, 3)} ${runAt(text, 7)}` });
  }));
  const blocks = blocksIn(yjs.getText(TEXT));
  const del = { kind: "del", fields: { s: "sugg1", by: "agent", name: null } };

  expect(blocks.map((block): unknown[] => [block.attrs.spans, block.content.toJSON()])).toEqual([
    [[{ kind: "comment", fields: { thread: "t1" } }, del], [{ type: "text", text: "one" }]],
    [[del], [{ type: "text", text: "two" }]],
  ]);
});

test.each([{ kind: "heading" }, { alt: "A cat" }])("[PROSE-34] a `set` to what a kind of block has is taken: %o", (to) => {
  const document = writtenAs("one");

  expect(refusalOf(merging(document, spanning(document, (spans, client) => { spans.set("a", { kind: "set", s: "sugg1", by: "agent", to, runs: `${client}.3.1` }); })))).toBe("done");
});

test("[PROSE-34] a link said of a marker, or a `set` said of letters, is no part of them", () => {
  const document = writtenAs("one");
  const before = readText(document, "outline");
  mergedInto(document, doneBy(document, (text, yjs) => {
    spansOf(yjs).set("a", { kind: "link", href: HERE, runs: runAt(text, 3) });
    spansOf(yjs).set("b", { kind: "set", s: "sugg1", by: "agent", to: { kind: "heading" }, runs: runAt(text, 1) });
  }));

  expect(readText(document, "outline")).toBe(before);
});

test("[PROSE-34] a marker that has spans among its attributes is refused, and the refusal says so", () => {
  const document = writtenAs("one");
  const update = doneBy(document, (text) => { text.insertEmbed(text.length, markerOf({ type: "textblock", id: "two", spans: [] })); });

  expect(refusalOf(merging(document, update))).toMatchObject({ error: "InvalidParams", message: expect.stringContaining("attribute spans") as unknown });
});

test("[PROSE-34] of two links that a letter has, it has the one whose key sorts last", () => {
  const document = writtenAs("one");
  mergedInto(document, spanning(document, (...[spans, client, clock]) => {
    spans.set("b", { kind: "link", href: THERE, runs: `${client}.${String(clock)}.2` });
    spans.set("a", { kind: "link", href: HERE, runs: `${client}.${String(clock + 1)}.2` });
  }));

  expect(linesOf(document)).toStrictEqual([`[on](${THERE})[e](${HERE})`]);
});

test("[PROSE-34] words typed before, in and after a link while others delete beside it are no part of it, and it keeps its own", () => {
  const document = writtenAs(`one [two](${HERE}) three`);
  const typed = [4, 5, 7].map((at) => doneBy(document, (text) => { text.insert(at, "x"); }));
  const gone = doneBy(document, (text) => { text.delete(2, 3); });
  [...typed, gone].forEach((update) => { mergedInto(document, update); });

  expect(linesOf(document)).toStrictEqual([`onxx[wo](${HERE})x three`]);
});

test("[PROSE-34] a link that an agent makes while a person moves its block, by undo too, is on the words where they are then", () => {
  const document = writtenAs("one two\n\nthree");
  const person = personAt(document);
  person.text.delete(0, 8);
  person.history.undo();
  editedIn(document, linked("two", HERE));
  person.save();
  editedIn(document, { op: "move", target: { blocks: idsOf(document).slice(0, 1) }, at: { root: true }, side: "end" });

  expect(linesOf(document)).toStrictEqual(["three", `one [two](${HERE})`]);
});

test("[PROSE-34] a link changes, shrinks to what is left of it, and goes with its entry", () => {
  const document = writtenAs(`[one two three](${HERE})`);
  editedIn(document, linked("two", THERE));

  expect(linesOf(document)).toStrictEqual([`[one](${HERE}) [two](${THERE}) [three](${HERE})`]);

  editedIn(document, linked("one ", false));
  editedIn(document, linked("two", false));
  editedIn(document, linked(" three", false));

  expect([linesOf(document), entriesIn(document)]).toStrictEqual([["one two three"], []]);
});

test("[PROSE-34] [PROSE-15] a restore brings back a link and the words that it was on", () => {
  const document = writtenAs(`one [two](${HERE}) three`);
  const earlier = [...document.parts];
  editedIn(document, { op: "replace", target: { find: "two" }, content: { text: "2" }, force: true });
  editedIn(document, { op: "delete", target: { blocks: idsOf(document) }, force: true });
  save(document, proseModel.restore(document, earlier));

  expect(linesOf(document)).toStrictEqual([`one [two](${HERE}) three`]);
});

/** Three people who write and delete at once, some of them late, in a text of which the capitals are a link, and who all have all of it in the end. */
const linkedLettersAfter = (seed: number): { linked: string; plain: string } => {
  const random = seeded(seed);
  const pick = (count: number): number => Math.floor(random() * count);
  const start = proseModel.state(writtenAs(`abc[DEF](${HERE})ghi[JKL](${HERE})mno`));
  const people = [docFrom(start), docFrom(start), docFrom(start)];
  for (let turn = 0; turn < 40; turn += 1) {
    const [one, other] = [people[pick(3)] ?? new Y.Doc(), people[pick(3)] ?? new Y.Doc()];
    const text = one.getText(TEXT);
    const at = pick(text.length);
    [() => { text.insert(at, "z"); }, () => { text.delete(at, text.length - at > 2 ? 1 : 0); }, () => { Y.applyUpdate(one, Y.encodeStateAsUpdate(other)); }][pick(3)]?.();
  }
  const all = docFrom(Y.mergeUpdates(people.map((one) => Y.encodeStateAsUpdate(one))));
  const words = blocksIn(all.getText(TEXT)).flatMap(({ children }) => children);
  const saying = (isLinked: boolean): string => words.filter(({ marks }) => marks.length > 0 === isLinked).map(({ text }) => text).join("");
  return { linked: saying(true), plain: saying(false) };
};

test("[PROSE-34] no letter gets a link or loses its own, however people write and delete around it at once", () => {
  const after = Array.from({ length: 300 }, (_, seed) => linkedLettersAfter(seed));

  expect(after.map(({ linked: letters }) => letters).join("")).toMatch(/^[A-Z]{200,}$/u);
  expect(after.map(({ plain }) => plain).join("")).not.toMatch(/[A-Z]/u);
});

/** A block with a thread on it as a whole, before one that someone suggests to move and that has no words any more. */
const beforeEmpty = (): Kept => {
  const document = writtenAs("words\n\nx\n\nlast");
  const [first = "", second = "", last = ""] = idsOf(document);
  save(document, worked(asking(document, { thread: "t1", anchor: { blocks: [first] } })).change);
  save(document, worked(asking(document, { ops: [{ op: "move", target: { blocks: [second] }, at: { blocks: [last] }, side: "after" }], suggest: true })).change);
  mergedInto(document, typedIn(document, [1, (letters) => { letters.delete(0, 1); }]));
  return document;
};

const JOINS: [string, (document: Kept) => void][] = [
  ["an agent", (document) => { editedIn(document, { op: "join", target: { blocks: idsOf(document).slice(0, 2) } }); }],
  ["a person", (document) => {
    mergedInto(document, doneBy(document, (text) => {
      const edit = new Transform(schema.node("doc", null, blocksIn(text)));
      writeEdit(text, edit.join(edit.doc.child(0).nodeSize));
    }));
  }],
];

test.each(JOINS)("[PROSE-41] when %s joins a block without words to one with a thread, the block keeps the thread, and nothing that was said of the other", (_who, join) => {
  const document = beforeEmpty();
  join(document);

  expect(readText(document).match(/^@\w+ \w+(.*)\nwords$/mu)?.[1]).toBe(" comment=t1");
});
