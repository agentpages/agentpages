import { expect, test } from "vitest";
import { docFrom, done, idsIn, textOf } from "./support/prose.ts";

const CHIPPED = "Ship :date[2026-09-29] with :mention[me], :pick[Done]{enum=status} in :tab[Budget]";

const markdownOf = (doc: Parameters<typeof textOf>[0]): string =>
  textOf(doc, { kind: "document" })
    .split("\n")
    .filter((line) => !line.startsWith("@"))
    .join("\n");

const written = (markdown: string): ReturnType<typeof done>["doc"] => done(docFrom("Plan"), { op: "insert", at: { root: true }, side: "end", content: { markdown } }).doc;

test("[PROSE-27] chips come back as they were written, under the ids of what they name", () => {
  expect(markdownOf(written(CHIPPED))).toBe("Plan\nShip :date[2026-09-29] with :mention[me], :pick[Done]{enum=status} in :tab[Budget]{id=t2}");
});

test("[PROSE-27] chips stay through words changed around them, a split, a join and a change of kind", () => {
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

test("[PROSE-27] [DOC-34] a chip in a cell of a table is read in its cell, and the outline shows chips", () => {
  const doc = written("| Task | Due |\n|-|-|\n| Ship | :date[2026-09-29] |\n\nOn :pick[To do]{enum=status}");

  expect(markdownOf(doc)).toContain("| Ship | :date[2026-09-29] |");
  expect(textOf(doc, { kind: "outline" })).toMatch(/On :pick\[To do\]\{enum=status\}$/u);
});

test("[PROSE-27] text that only looks like a chip stays text", () => {
  const doc = done(docFrom("Plan"), { op: "insert", at: { find: "Plan" }, side: "after", content: { text: " :date[2026-09-29] and :tab[Budget]" } }).doc;
  const escaped = String.raw`Plan \:date\[2026-09-29] and \:tab\[Budget]`;

  expect(markdownOf(doc)).toBe(escaped);
  expect(markdownOf(done(docFrom("x"), { op: "replace", target: { find: "x" }, content: { markdown: escaped } }).doc)).toBe(escaped);
});
