import { isOfNew, proseModel, runsIn, sayRedone, spansOf, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, type Kept, readings, writtenAs, merging } from "./support/prose-live.ts";
import { below, seeded } from "./support/random.ts";

/** A person whose editor undoes and redoes what they did, as Yjs's UndoManager does, and syncs with the Store. */
const undoerOf = (document: Kept, client: number) => {
  const yjs = docFrom(proseModel.state(document));
  yjs.clientID = client;
  const text = yjs.getText(TEXT);
  let synced = Y.encodeStateVector(yjs);
  const sync = (): boolean => {
    const verdict = merging(document, Y.encodeStateAsUpdate(yjs, synced));
    if (verdict.ok) document.parts.push(...(verdict.value === null ? [] : [verdict.value.update]));
    Y.applyUpdate(yjs, proseModel.state(document));
    synced = Y.encodeStateVector(yjs);
    return verdict.ok;
  };
  const undo = new Y.UndoManager(text, { captureTimeout: 0 });
  undo.on("stack-item-popped", ({ stackItem }) => {
    sayRedone(text, { undone: stackItem, rest: [], most: Infinity });
  });
  return { yjs, text, undo, sync };
};

type Undoer = ReturnType<typeof undoerOf>;

/** Where a block is in the text, and how many places it takes. */
const placeOf = (text: Y.Text, block: number): { start: number; size: number } => {
  const runs = runsIn(text);
  const start = runs[block]?.start ?? 0;
  return { start, size: (runs[block + 1]?.start ?? text.length) - start };
};

/** One thing a person does, at random. Whether what they sent, if they synced, merged. */
const actOf = (random: () => number) => (person: Undoer): boolean => {
  const { text } = person;
  const count = runsIn(text).length;
  const [act, { start, size }] = [below(random, 7), placeOf(text, below(random, count))];
  const acts: (() => unknown)[] = [
    () => { text.insert(start + below(random, size), "xy"); },
    () => { if (size > 1) text.delete(start + below(random, size - 1), 1); },
    () => { if (start + size < text.length) text.delete(start + size - 1, 1); },
    () => person.undo.undo(),
    () => person.undo.redo(),
    () => { if (count > 1) text.delete(start, size); },
  ];
  return act === 6 ? person.sync() : (acts[act]?.(), true);
};

/** Two people do things at random, at once or not. Whether every update merged, and the people, the state and the log agree. */
const undoPlay = (seed: number, doing: typeof actOf): boolean => {
  const document = writtenAs("abcdef\n\nghijkl\n\nmnop");
  const people = [undoerOf(document, 1), undoerOf(document, 2)];
  const random = seeded(seed);
  const merged = Array.from({ length: 40 }, () => people.filter(() => random() < 0.5).every(doing(random))).every(Boolean);
  const synced = [...people, ...people].map((person) => person.sync()).every(Boolean);
  const shown = [...people.map(({ text }) => JSON.stringify(text.toDelta())), JSON.stringify(docFrom(proseModel.state(document)).getText(TEXT).toDelta())];
  return merged && synced && new Set(shown).size === 1 && new Set(readings(document)).size === 1;
};

test("[PROSE-12] what Yjs's UndoManager writes to undo a join or a delete merges, and everyone has the same document", () => {
  expect(Array.from({ length: 700 }, (_, seed) => seed).filter((seed) => !undoPlay(seed, actOf))).toStrictEqual([]);
});

/** One thing a person does to the marker of one of two blocks, at random, or a sync. Whether what they sent, if they synced, merged. */
const markOf = (random: () => number) => (person: Undoer): boolean => {
  const marker = runsIn(person.text)[below(random, 2)]?.marker;
  const acts: (() => unknown)[] = [
    () => marker?.set("depth", below(random, 5)),
    () => marker?.set("kind", ["heading", "bullet", "check", "quote"][below(random, 4)]),
    () => marker?.set("checked", random() < 0.5),
    () => { marker?.delete(["depth", "checked", "language", "id"][below(random, 4)] ?? ""); },
    () => person.undo.undo(),
    () => person.undo.undo(),
    () => person.undo.redo(),
  ];
  const act = below(random, acts.length + 2);
  return act >= acts.length ? person.sync() : (acts[act]?.(), true);
};

test("[PROSE-12] what people set, unset and undo of the same markers at once merges, and everyone has the same document", () => {
  expect(Array.from({ length: 700 }, (_, seed) => seed).filter((seed) => !undoPlay(seed, markOf))).toStrictEqual([]);
});

test("[PROSE-19] two people who remove one word at once and both undo see it once", () => {
  const document = writtenAs("one two");
  const people = [undoerOf(document, 1), undoerOf(document, 2)];
  for (const { text } of people) text.delete(4, 3);
  for (const person of people) person.sync();
  for (const { undo } of people) undo.undo();
  for (const person of [...people, ...people]) person.sync();

  expect([blocksOf(document), ...people.map(({ text }) => text.toJSON())]).toStrictEqual([["one two"], "one two", "one two"]);
});

/** The keys of the spans and of the marker of a text that stay when what wrote them is undone, as an editor undoes. */
const keptAfterUndo = (write: (spans: Y.Map<unknown>, marker: Y.Map<unknown>) => void): string[][] => {
  const yjs = new Y.Doc();
  const [text, spans, marker] = [yjs.getText(TEXT), spansOf(yjs), new Y.Map<unknown>()];
  text.insertEmbed(0, marker);
  const undo = new Y.UndoManager([text, spans], { deleteFilter: (item) => !isOfNew(text, item) });
  write(spans, marker);
  undo.undo();
  return [[...spans.keys()], [...marker.keys()]];
};

test("[PROSE-34] an undo of typing keeps the entries of the suggestion or the thread the letters were typed in, and takes back the rest", () => {
  const kept = keptAfterUndo((spans, marker) => {
    spans.set("ins", { kind: "ins", s: "sugg1", by: "agent", runs: "1.0.1" });
    spans.set("comment", { kind: "comment", thread: "t1", runs: "1.0.1" });
    spans.set("over", { kind: "ins", s: "sugg1", by: "agent", over: true, runs: "1.0.1" });
    spans.set("link", { kind: "link", href: "https://a.io", runs: "1.0.1" });
    marker.set("ins", "a field of the marker");
  });

  expect(kept).toStrictEqual([["ins", "comment"], []]);
});
