import type { DocOp, DocPlaces } from "@agentpages/protocol";
import { edit } from "@agentpages/prose";
import { expect, test } from "vitest";
import { atEnd } from "./support/markdown.ts";
import { AGENT, counting, docFrom, NAMES } from "./support/prose.ts";

type Asked = Omit<Extract<DocOp, { op: "set" }>, "op" | "target">;

/** A row, a column or a cell of a table. */
type Place = Pick<DocPlaces, "row" | "col">;

/** Values of the attributes of a set that no block below has. */
const ASKED: readonly Asked[] = [
  { level: 5 },
  { checked: true },
  { start: 7 },
  { language: "zig" },
  { align: "center" },
  { align: "justify" },
  { color: "purple" },
  { header: false },
  { colspan: 2 },
  { rowspan: 2 },
  { alt: "Zebra" },
  { caption: "Zebra" },
  { font: "mono" },
  { headingFont: "mono" },
  { width: "wide" },
  { width: 333 },
];

const CHART = '```chart\n{"mark": "bar", "x": "M", "y": ["S"]}\n\nM,S\nMay,3\n```';

const PAGE = '::page{url="https://pages.test/p/00000000-0000-4000-8000-000000000002/secret"}';

const TABLE = "| a | b |\n|---|---|\n| c | d |\n| e | f |";

/** What becomes of a set beside an op that changes the document anyway: what was asked is there, or why it is refused, or it is lost. */
const outcomeOf = (markdown: string, [place, asked]: [Place, Asked]): string => {
  const op: DocOp = { op: "set", target: { blocks: ["a0"], ...place }, ...asked };
  const made = edit(docFrom(markdown), { ops: [op, atEnd("more")], by: AGENT, random: counting(), names: NAMES, suggest: false });
  if ("refusal" in made) return `${made.refusal.code}: ${made.refusal.message}`;
  const after = JSON.stringify(made.transform.doc.toJSON());
  return Object.entries(asked).every((entry) => after.includes(JSON.stringify(Object.fromEntries([entry])).slice(1, -1))) ? "there" : "lost";
};

/** The attributes that something takes, as they are asked. */
const takenBy = (markdown: string, { place = {}, beside = {} }: { place?: Place | undefined; beside?: Asked } = {}): string[] => {
  const outcomes = ASKED.map((asked) => ({ name: Object.entries(asked).join().replace(",", "="), outcome: outcomeOf(markdown, [place, { ...beside, ...asked }]) }));
  const strange = outcomes.filter(({ outcome }) => outcome !== "there" && !outcome.startsWith("wrong_target: "));
  expect(strange).toStrictEqual([]);
  return outcomes.filter(({ outcome }) => outcome === "there").map(({ name }) => name);
};

const OF_TEXT = ["level=5", "checked=true", "start=7", "language=zig", "align=center", "align=justify"];

test.each<[string, string, string[], Place?]>([
  ["a paragraph", "a", OF_TEXT],
  ["a heading", "# a", OF_TEXT],
  ["an item", "- a", OF_TEXT],
  ["a task", "- [ ] a", OF_TEXT],
  ["code", "```ts\na\n```", OF_TEXT],
  ["a chart", CHART, OF_TEXT],
  ["a divider", "---", []],
  ["a table of contents", "::toc", []],
  ["a pending section", "::pending[Risks: what could slip]", []],
  ["a page in a frame", PAGE, []],
  ["a picture", "![a](file:dot)", ["align=center", "align=justify", "alt=Zebra", "caption=Zebra", "width=333"]],
  ["a table", TABLE, ["align=center", "color=purple", "header=false", "width=333"]],
  ["a row", TABLE, ["align=center", "color=purple", "header=false", "width=333"], { row: 2 }],
  ["a column", TABLE, ["align=center", "color=purple", "header=false", "width=333"], { col: 1 }],
  ["a cell", TABLE, ["align=center", "color=purple", "header=false", "colspan=2", "rowspan=2", "width=333"], { row: 2, col: 1 }],
])("[PROSE-33] a set gives %s what it can have, and refuses everything else", (...[, markdown, taken, place]) => {
  expect(takenBy(markdown, { place })).toStrictEqual(taken);
});

test.each<[NonNullable<Asked["kind"]>, string[]]>([
  ["paragraph", []],
  ["heading", ["level=5"]],
  ["bullet", []],
  ["ordered", ["start=7"]],
  ["check", ["checked=true"]],
  ["toggle", []],
  ["quote", []],
  ["code", ["language=zig"]],
])("[PROSE-33] a set that makes a block a %s takes what that kind has, and refuses what another has", (kind, own) => {
  expect(takenBy("a", { beside: { kind } })).toStrictEqual([...own, "align=center", "align=justify"]);
});

test.each<[string, Asked, string]>([
  ["a caption", { caption: "Sales" }, "Text has no `caption`, which is of a picture. Send the id of one, or write the words as a paragraph."],
  ["a colour", { color: "red" }, "Text has no `color`, which is of cells. Colour words with the op `format`."],
  ["a header", { header: true }, "Text has no `header`, which is of a table. Send its id in `blocks`."],
  ["a span", { colspan: 2 }, "Text has no `colspan`, which is of a cell. Send the id of its table in `blocks`, with `row` and `col`."],
  ["the level of no heading", { kind: "quote", level: 2 }, '`level` is of the kind "heading", and the blocks become "quote". Leave out one of the two.'],
])("[PROSE-11] %s for a paragraph is refused, with what to send instead", (...[, asked, message]) => {
  expect(outcomeOf("a", [{}, asked])).toBe(`wrong_target: ops[0]: ${message}`);
});
