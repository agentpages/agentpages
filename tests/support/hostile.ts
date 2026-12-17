import * as Y from "yjs";
import { type Open, opened } from "./things-live.ts";
import { type Random, seeded } from "./random.ts";

/** What somebody may write into `elements` that is no entry with one value. */
export const ODD: [string, (yjs: Y.Doc) => void][] = [
  ["a map in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Y.Map()); }],
  ["a text in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Y.Text("red")); }],
  ["bytes in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Uint8Array(3)); }],
  ["a document in an entry", (yjs) => { yjs.getMap("elements").set("a/color", new Y.Doc()); }],
  ["a map that holds something", (yjs) => { yjs.getMap("elements").set("n/color", new Y.Map([["a", 1]])); }],
  ["a map after a value", (yjs) => { yjs.getMap("elements").set("a/top", "1px"); yjs.getMap("elements").set("a/color", new Y.Map()); }],
  ["a list in place of a map", (yjs) => { yjs.getArray("more").push([1]); }],
];

/** An update with some bytes of it changed. */
const broken = (update: Uint8Array, random: Random): Uint8Array => {
  const changes = new Map(Array.from({ length: 1 + Math.floor(random() * 3) }, () => [Math.floor(random() * update.length), Math.floor(random() * 256)]));
  return update.map((byte, at) => changes.get(at) ?? byte);
};

/**
 * What a document reads as after updates that came with bytes changed, and of something an agent does last: to the Store, and to
 * whoever has what it sent.
 */
export const bothAfterBroken = <T>(document: Open<T>, { updates, last, random }: { updates: Uint8Array[]; last: (document: Open<T>) => void; random: Random }): string[] => {
  for (const update of updates) {
    const verdict = document.of.model.merge(document, { update: broken(update, random), by: { id: "agent" } });
    if (verdict.ok && verdict.value !== null) document.parts.push(verdict.value.update);
  }
  last(document);
  const other = new Y.Doc();
  document.parts.forEach((part) => { Y.applyUpdate(other, part); });
  return [opened(document), other].map((yjs) => JSON.stringify(document.of.read(yjs)));
};

/** Of 200 documents after broken updates: those that the Store and others have differently, and those in which the agent could not add its `last`. */
export const wrongAfterBroken = (seed: number, after: (random: Random) => string[]): { different: string[][]; stuck: string[][] } => {
  const random = seeded(seed);
  const ends = Array.from({ length: 200 }, () => after(random));
  return { different: ends.filter(([stored, held]) => stored !== held), stuck: ends.filter(([stored]) => !String(stored).includes('"last"')) };
};
