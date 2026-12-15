import { againOf, blocksIn, complete, repairIds, schema, stepsWritten, yjsOf } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { seeded } from "./support/random.ts";
import { bullet, cell, END, type Parts, rowPart, TABLE, textOf } from "./support/table-parts.ts";

/** The letters that an editor writes into a text of some parts when it makes a change of it. */
const lettersWritten = (parts: Parts, change: (edit: Transform) => void): string[] => {
  const text = textOf(parts);
  const written: string[] = [];
  text.observe(({ delta }) => { written.push(...delta.flatMap(({ insert }) => (typeof insert === "string" ? [insert] : []))); });
  const edit = new Transform(schema.node("doc", null, blocksIn(text)));
  change(edit);
  stepsWritten(text, [[edit], { most: 400 }]);
  return written;
};

test("[PROSE-19] letters without a block of their own are not written again when an editor names their block", () => {
  const parts = [TABLE, rowPart("r1"), cell("c1"), "left", cell("c2"), "a book", bullet("b2"), END];

  expect(lettersWritten(parts, (edit) => { repairIds(edit, seeded(1)); })).toStrictEqual([]);
});

test("[PROSE-19] a block stays as it is when an editor takes away a large table and another block of the same name", () => {
  const rows = Array.from({ length: 5 }, (_each, at) => [rowPart(`r${at}`), cell("c1"), bullet(`b${at}`)]).flat();
  const parts = ["one", bullet("same"), TABLE, ...rows, END, "two", bullet("same")];

  expect(lettersWritten(parts, (edit) => { edit.delete(0, edit.doc.content.size - edit.doc.child(2).nodeSize); })).toStrictEqual([]);
});

test("[PROSE-19] [PROSE-46] letters without a block get one beside a large table that changes, and nothing else does", () => {
  const rows = Array.from({ length: 5 }, (_each, at) => [rowPart(`r${at}`), cell("c1"), bullet(`b${at}`)]).flat();
  const text = textOf([TABLE, rowPart("r"), cell("c"), "left", cell("d"), bullet("b"), ...rows, END]);
  const edit = new Transform(schema.node("doc", null, blocksIn(text)));
  const rowsGone = edit.doc.child(0).children.slice(1);
  edit.delete(edit.doc.content.size - 1 - rowsGone.reduce((sum, { nodeSize }) => sum + nodeSize, 0), edit.doc.content.size - 1);
  repairIds(edit, seeded(1));
  stepsWritten(text, [[edit], { most: 400 }]);

  expect(blocksIn(text).map((node) => node.toJSON() as unknown)).toStrictEqual(edit.doc.children.map((node) => node.toJSON() as unknown));
});

/** Rows with a word each. */
const rowsOf = (name: string, count: number): Parts =>
  Array.from({ length: count }, (_each, at) => [rowPart(`${name}${at}`), cell("c1"), `word ${name}${at}`, bullet(`${name}b${at}`)]).flat();

const lettersIn = (text: Parameters<typeof blocksIn>[0]): number => blocksIn(text).reduce((sum, { textContent }) => sum + textContent.length, 0);

/** Of how many letters a document says that they are written again. */
const againIn = (yjs: Parameters<typeof againOf>[0]): number => [...againOf(yjs).values()].reduce<number>((sum, value) => sum + Number(String(value).split(".")[0]), 0);

test("[PROSE-19] [PROSE-46] when a large table is moved, each update that writes letters again says which they are", () => {
  const text = textOf([TABLE, ...rowsOf("r", 5), END, { type: "table", id: "t2" }, ...rowsOf("s", 9), END]);
  const [yjs, before] = [yjsOf(text), lettersIn(text)];
  const updates: { letters: number; said: number }[] = [];
  yjs.on("afterTransaction", () => { updates.push({ letters: lettersIn(text), said: againIn(yjs) }); });
  const edit = new Transform(schema.node("doc", null, blocksIn(text)));
  const table = edit.doc.child(0);
  edit.insert(edit.doc.content.size, table).delete(0, table.nodeSize);
  stepsWritten(text, [[edit], { most: 600 }]);
  const coming = updates.filter(({ letters }) => letters > before);

  expect(coming.length).toBeGreaterThan(4);
  expect(coming.filter(({ letters, said }) => said < letters - before)).toStrictEqual([]);
});

test("[PROSE-19] blocks that move past others of the same names and words are said to be written again", () => {
  const names = ["one", "two", "three"];
  const parts = [...names, "one", "two", "last"].flatMap((name) => [`words of ${name}`, bullet(name)]);
  const text = textOf(parts);
  const move = new Transform(schema.node("doc", null, blocksIn(text)));
  const moved = move.doc.children.slice(0, names.length);
  move.insert(move.doc.content.size, moved).delete(0, moved.reduce((sum, { nodeSize }) => sum + nodeSize, 0));
  const completing = new Transform(move.doc);
  complete(completing, seeded(1));
  stepsWritten(text, [[move, completing], { most: 600 }]);

  expect(blocksIn(text).map(({ textContent }) => textContent)).toStrictEqual(["one", "two", "last", ...names].map((name) => `words of ${name}`));
  expect(againIn(yjsOf(text))).toBe(names.reduce((sum, name) => sum + `words of ${name}`.length + 1, 0));
});
