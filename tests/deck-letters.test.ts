import type { DeckOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { openingWords, type OpenWords, sent, typing } from "./support/deck-person.ts";
import { type AgentDeck, newDeck, slideOf } from "./support/deck-tools.ts";
import { cell, html, innerOf, PLAN, rowsIn, text } from "./support/deck-words.ts";
import { op } from "./support/store.ts";

/** A deck, and the words of one element in it with letters that a person typed and nobody else has. */
const typedIn = async (id: string, typed: { after: string; letters: string }): Promise<{ deck: AgentDeck; copy: OpenWords }> => {
  const deck = await newDeck(PLAN);
  const copy = await openingWords(deck, id);
  typing(copy, typed);
  return { deck, copy };
};

const sending = (deck: AgentDeck, copy: OpenWords): Promise<unknown> => sent(deck, { copies: [copy], opId: op(9) });

/** Where a person types, what an agent does meanwhile, and what is there when both have written. */
type Meeting = [title: string, [id: string, typed: { after: string; letters: string }, edit: DeckOp, left: string]];

const MEETINGS: Meeting[] = [
  ["right after the words that are quoted", ["p", { after: "six weeks", letters: " or so" }, { op: "replace", target: { find: "six weeks" }, content: text("ten weeks") }, "We move the <i>pilot</i> by ten weeks or so. Ana owns the pilot."]],
  ["within the words that are quoted", ["p", { after: "Ana", letters: " Maria" }, { op: "replace", target: { find: "Ana owns the pilot" }, content: text("Ana owns the test") }, "We move the <i>pilot</i> by six weeks. Ana Maria owns the test."]],
  ["in words that are quoted and made bold", ["p", { after: "six", letters: " long" }, { op: "format", target: { find: "six weeks" }, bold: true }, "We move the <i>pilot</i> by <b>six long weeks</b>. Ana owns the pilot."]],
  ["in an item, beside one that is quoted and gets another after it", ["l", { after: "Delft", letters: " and Ghent" }, { op: "insert", at: { find: "Costs fell" }, side: "after", content: html("<li>Sales rose</li>") }, "<li>Costs fell 12%</li><li>Sales rose</li><li>Two ports opened<ul><li>Delft and Ghent</li></ul></li><li>Ana leads sales</li>"]],
  ["in a cell, beside one that is quoted", ["q", { after: "high", letters: "er" }, { op: "replace", target: { find: "Note" }, content: text("Remark") }, "<tr><th>Year</th><th>Cost</th><th>Remark</th></tr><tr><td>2026</td><td>10</td><td>higher</td></tr><tr><td>2027</td><td>8</td><td></td></tr>"]],
  ["in a row, when a column comes before it", ["q", { after: "high", letters: "er" }, { op: "insert", at: { element: "q", col: 1 }, side: "before", content: html("<tr><th>No.</th></tr><tr><td>1</td></tr><tr><td>2</td></tr>") }, "<tr><th>No.</th><th>Year</th><th>Cost</th><th>Note</th></tr><tr><td>1</td><td>2026</td><td>10</td><td>higher</td></tr><tr><td>2</td><td>2027</td><td>8</td><td></td></tr>"]],
];

test.each(MEETINGS)("[DECK-56] [DECK-105] letters that a person typed and did not send stay, %s", async (_title, [id, typed, edit, left]) => {
  const { deck, copy } = await typedIn(id, typed);
  await deck.edit(edit);
  await sending(deck, copy);

  expect((await innerOf(deck, id)).replaceAll(/\n */gu, "")).toBe(left);
});

/** A table whose rows are written anew, with "high" in a cell that a person types in. */
const rewrittenAs = (...rows: string[][]): DeckOp => ({
  op: "replace",
  target: { element: "q" },
  content: html(`<table>${rows.map((cells) => `<tr>${cells.map((words) => `<td>${words}</td>`).join("")}</tr>`).join("")}</table>`),
  force: true,
});

const HIGHER = { after: "high", letters: "er" };

const WHOLE = [["Year", "Cost", "Note"], ["2026", "10", "high"], ["2027", "8", ""]];

/** A table that gets other rows and columns while a person types in it, and the rows that are left. */
const TABLES: [title: string, edit: DeckOp, left: string[][]][] = [
  ["a row comes before theirs", { op: "insert", at: { element: "q", row: 2 }, side: "before", content: html("<tr><td>2025</td><td>12</td><td></td></tr>") }, [["Year", "Cost", "Note"], ["2025", "12", ""], ["2026", "10", "higher"], ["2027", "8", ""]]],
  ["the row before theirs goes", { op: "delete", target: { element: "q", row: 1 }, force: true }, [["2026", "10", "higher"], ["2027", "8", ""]]],
  ["the column before theirs goes", { op: "delete", target: { element: "q", col: 2 }, force: true }, [["Year", "Note"], ["2026", "higher"], ["2027", ""]]],
  ["a row goes and another comes", rewrittenAs(["2026", "10", "high"], ["2027", "8", ""], ["2028", "7", ""]), [["2026", "10", "higher"], ["2027", "8", ""], ["2028", "7", ""]]],
  ["a row and a column come", rewrittenAs(["No.", "Year", "Cost", "Note"], ["0", "2025", "12", ""], ["1", "2026", "10", "high"], ["2", "2027", "8", ""]), [["No.", "Year", "Cost", "Note"], ["0", "2025", "12", ""], ["1", "2026", "10", "higher"], ["2", "2027", "8", ""]]],
  ["a row comes before theirs, which says more", rewrittenAs(["Year", "Cost", "Note"], ["2025", "12", ""], ["2026", "11", "high"], ["2027", "8", ""]), [["Year", "Cost", "Note"], ["2025", "12", ""], ["2026", "11", "higher"], ["2027", "8", ""]]],
  ["every other cell changes", rewrittenAs(["a", "b", "c"], ["d", "e", "high"], ["f", "g", "h"]), [["a", "b", "c"], ["d", "e", "higher"], ["f", "g", "h"]]],
  ["rows change places, and theirs is where it was", rewrittenAs(...WHOLE.toReversed()), [["2027", "8", ""], ["2026", "10", "higher"], ["Year", "Cost", "Note"]]],
];

test.each(TABLES)("[DECK-57] [DECK-60] [DECK-105] letters that a person typed in a cell stay in it when %s", async (_title, ...[edit, left]) => {
  const { deck, copy } = await typedIn("q", HIGHER);
  await deck.edit(edit);
  await sending(deck, copy);

  expect(rowsIn(await innerOf(deck, "q")).map((cells) => [...cells.matchAll(/<t[hd]>(.*?)<\/t[hd]>/gu)].map(([, words]) => words))).toStrictEqual(left);
});

test("[DECK-56] [DECK-105] letters typed in notes stay when an agent rewords a quote of them", async () => {
  const { deck, copy } = await typedIn("s1", { after: "Mention the ferry", letters: " to Delft" });
  await deck.edit({ op: "replace", target: { find: "Mention", within: "s1" }, content: text("Do not mention") });
  await sending(deck, copy);

  await expect(slideOf(deck, "s1")).resolves.toContain("<aside><p>Welcome all.</p><p>Do not mention the ferry to Delft.</p></aside>");
});

test("[DECK-105] a hash is of what is sent, and letters that come after an element was written anew stay", async () => {
  const { deck, copy } = await typedIn("t", { after: "plan", letters: " B" });
  await deck.edit({ op: "replace", target: { element: "t" }, content: html("<h1>Our harbour plan</h1>"), ifHash: await deck.hashOf({ element: "t" }) });
  await sending(deck, copy);

  await expect(innerOf(deck, "t")).resolves.toBe("Our harbour plan B");
});

/** What a hash is of, and an op that takes it. */
type Hashed = [title: string, thing: { slide: string } | { element: string }, edit: (ifHash: string) => DeckOp];

const HASHED: Hashed[] = [
  ["an element", { element: "q" }, (ifHash) => ({ op: "delete", target: { element: "q" }, ifHash })],
  ["a cell", { element: "q" }, (ifHash) => ({ op: "replace", target: cell(2, 3), content: text("low"), ifHash })],
  ["the slide it is on", { slide: "s1" }, (ifHash) => ({ op: "delete", target: { slide: "s1" }, ifHash })],
];

test.each(HASHED)("[DECK-34] [DECK-57] a hash of %s from before a person's letters came is refused with what is there, and the new one is taken", async (_title, ...[thing, edit]) => {
  const { deck, copy } = await typedIn("q", { after: "high", letters: "er" });
  const stale = await deck.hashOf(thing);
  await sending(deck, copy);

  await expect(deck.refused(edit(stale))).resolves.toMatchObject({ error: "Conflict", code: "guard_mismatch", current: expect.stringContaining("<td>higher</td>") as unknown });
  await expect(deck.edit(edit(await deck.hashOf(thing)))).resolves.toMatchObject({ seq: 3 });
});

test("[DECK-34] [DECK-56] a quote of words that a person changed meanwhile is refused, and nothing is written", async () => {
  const { deck, copy } = await typedIn("p", { after: "six", letters: "teen" });
  await sending(deck, copy);

  await expect(deck.refused({ op: "replace", target: { find: "by six weeks" }, content: text("by ten weeks") })).resolves.toMatchObject({ code: "find_none", current: expect.stringContaining("sixteen weeks") as unknown });
  await expect(innerOf(deck, "p")).resolves.toBe("We move the <i>pilot</i> by sixteen weeks. Ana owns the pilot.");
});
