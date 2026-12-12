import { expect, test } from "vitest";
import { docFrom, done, idsIn, markdownOf, refused, textOf } from "./support/prose.ts";

const CHIPPED = "Ship :date[2026-09-29] with :mention[me], :pick[Done]{enum=status} in :tab[Budget]";

const written = (markdown: string): ReturnType<typeof done>["doc"] => done(docFrom("Plan"), { op: "insert", at: { root: true }, side: "end", content: { markdown } }).doc;

test("[PROSE-44] chips come back as they were written, under the ids of what they name", () => {
  expect(markdownOf(written(CHIPPED))).toBe("Plan\nShip :date[2026-09-29] with :mention[me], :pick[Done]{enum=status} in :tab[Budget]{id=t2}");
});

test("[PROSE-44] chips stay through words changed around them, a split, a join and a change of kind", () => {
  const doc = written(CHIPPED);
  const [, id = ""] = idsIn(doc);
  const reworded = done(doc, { op: "replace", target: { find: "Ship  with" }, content: { text: "Send  with" } }).doc;
  const split = done(reworded, { op: "split", target: { find: "with" } }).doc;
  const [, first = "", second = ""] = idsIn(split);
  const joined = done(done(split, { op: "join", target: { blocks: [first, second] } }).doc, { op: "set", target: { blocks: [first] }, kind: "bullet" }).doc;

  expect(markdownOf(reworded)).toBe("Plan\nSend :date[2026-09-29] with :mention[me], :pick[Done]{enum=status} in :tab[Budget]{id=t2}");
  expect(markdownOf(joined)).toBe("Plan\n- Send :date[2026-09-29] with :mention[me], :pick[Done]{enum=status} in :tab[Budget]{id=t2}");
  expect(idsIn(joined)).toContain(id);
});

test("[PROSE-44] [DOC-34] a chip in a cell of a table is read in its cell, and the outline shows chips", () => {
  const doc = written("| Task | Due |\n|-|-|\n| Ship | :date[2026-09-29] |\n\nOn :pick[To do]{enum=status}");

  expect(markdownOf(doc)).toContain("| Ship | :date[2026-09-29] |");
  expect(textOf(doc, { kind: "outline" })).toMatch(/On :pick\[To do\]\{enum=status\}$/u);
});

test("[PROSE-44] text that only looks like a chip stays text", () => {
  const doc = done(docFrom("Plan"), { op: "insert", at: { find: "Plan" }, side: "after", content: { text: " :date[2026-09-29] and :tab[Budget]" } }).doc;
  const escaped = String.raw`Plan \:date\[2026-09-29] and \:tab\[Budget]`;

  expect(markdownOf(doc)).toBe(escaped);
  expect(markdownOf(done(docFrom("x"), { op: "replace", target: { find: "x" }, content: { markdown: escaped } }).doc)).toBe(escaped);
});

test("[PROSE-44] a quote finds a chip by its label, and a replace changes the chip without the words around it", () => {
  const doc = written(CHIPPED);
  const [, id = ""] = idsIn(doc);
  const moved = done(doc, { op: "replace", target: { find: "2026-09-29" }, content: { markdown: ":date[2026-10-01]" } });
  const picked = done(moved.doc, { op: "replace", target: { find: "done in budget" }, content: { markdown: ":pick[To do]{enum=status} in :tab[Budget]" } }).doc;

  expect(markdownOf(picked)).toBe("Plan\nShip :date[2026-10-01] with :mention[me], :pick[To do]{enum=status} in :tab[Budget]{id=t2}");
  expect(idsIn(picked)).toContain(id);
  expect(textOf(doc, { kind: "search", text: "Budget" })).toContain(":tab[Budget]{id=t2}");
});

test("[PROSE-44] a label quoted twice needs nth, and all changes every chip it names", () => {
  const doc = written("On :pick[Done]{enum=status} and :pick[Done]{enum=status}");

  expect(refused(doc, { op: "replace", target: { find: "Done" }, content: { markdown: ":pick[To do]{enum=status}" } }).code).toBe("find_repeats");
  expect(markdownOf(done(doc, { op: "replace", target: { find: "Done", nth: 2 }, content: { markdown: ":pick[To do]{enum=status}" } }).doc)).toBe("Plan\nOn :pick[Done]{enum=status} and :pick[To do]{enum=status}");
  expect(markdownOf(done(doc, { op: "replace", target: { find: "Done", all: true }, content: { markdown: ":pick[To do]{enum=status}" } }).doc)).toBe("Plan\nOn :pick[To do]{enum=status} and :pick[To do]{enum=status}");
});
