import { faultsOf, NO_FAULTS, played, turnOf } from "../support/play.ts";
import { insertBlocks, runsIn, schema } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import type { Typist } from "../support/doc-company.ts";
import { editing, others, page, press, spansOf, type } from "../support/doc-editor.ts";
import { caretAfter } from "../support/doc-tables.ts";
import { company, placeAt, SAID, seenBy, typedInTurns, whole } from "../support/doc-turns.ts";
import { addAsAgent } from "../support/play-agent.ts";
import { changeWay, goingOn } from "../support/play-people.ts";

/** A document, the words the caret is put after, and the text with a bar where that is. */
const PLACES = [
  { where: "the end of a block", markdown: "we won", after: "we won", words: "we won|" },
  { where: "the start of a block", markdown: "one by one", after: "", words: "|one by one" },
  { where: "the middle of a block", markdown: "we oone by one", after: "we o", words: "we o|one by one" },
  { where: "the first cell of a table", markdown: "| won | b |\n|---|---|\n| c | d |", after: "won", words: "won|bcd" },
  { where: "the middle of the last cell", markdown: "first\n\n| a | b |\n|---|---|\n| c | we won |\n\nlast", after: "we", words: "first\nabcwe| won\nlast" },
  { where: "a block after two tables", markdown: "| a | b |\n|---|---|\n| c | d |\n\n| e | f |\n|---|---|\n\nwe won", after: "we", words: "abcd\nef\nwe| won" },
];

const CASES = PLACES.flatMap(({ where, ...place }) => [1, 2, 3, 4].flatMap((seed) => [0, 300, 700].map((between) => ({ where, place, seed, between }))));

test.each(CASES)("[PROSE-61] what two people type in turns at $where stays whole, with $between ms between two letters (seed $seed)", async ({ place, seed, between }) => {
  const doc = await company(seed, place.markdown);
  doc.people.forEach(({ opened }) => { caretAfter(opened, place.after); });
  const [one, other] = await typedInTurns(doc, between);

  expect(other).toBe(one);
  expect(whole(place.words)).toContain(one);
});

const SEEDS = [1, 2, 3, 4, 5, 6];

const enter = (person: Typist): void => {
  placeAt(person, 4);
  press(person.opened, "Enter");
};

test.each(SEEDS)("[PROSE-61] what two people type in turns in an empty block stays whole (seed %i)", async (seed) => {
  const doc = await company(seed, "one");
  doc.people.slice(1).forEach(enter);
  await doc.rest();
  doc.people.forEach((person) => { placeAt(person, 6); });
  const [one, other] = await typedInTurns(doc, 300);

  expect(other).toBe(one);
  expect(whole("one\n|")).toContain(one);
});

test.each(SEEDS)("[PROSE-61] what two people type in turns after both pressed Enter at one place stays whole (seed %i)", async (seed) => {
  const doc = await company(seed, "one");
  doc.people.forEach(enter);
  const [one = "", other] = await typedInTurns(doc, 300);

  expect(other).toBe(one);
  expect(SAID.filter((said) => !one.includes(said))).toStrictEqual([]);
});

const LINES = ["no", "---", "ab|ab", "end"];

const KEPT: [what: string, change: [act: (body: Y.Text) => void, lines: string[]]][] = [
  ["a letter beside it", [(body) => { body.insert(6, "x"); }, ["no", "---", "ab|xab", "end"]]],
  ["the same letter before its own", [(body) => { body.insert(5, "b"); }, ["no", "---", "abb|ab", "end"]]],
  ["the same letter behind its own", [(body) => { body.insert(6, "b"); }, ["no", "---", "ab|bab", "end"]]],
  ["letters in place of its own", [(body) => { body.delete(5, 1); body.insert(5, "xy"); }, ["no", "---", "axy|ab", "end"]]],
  ["all letters of its block again", [(body) => { body.delete(4, 4); body.insert(4, "abab"); }, ["no", "---", "ab|ab", "end"]]],
  ["letters in place of those behind it", [(body) => { body.delete(6, 2); body.insert(6, "xy"); }, ["no", "---", "ab|xy", "end"]]],
  ["letters in other blocks", [(body) => { body.delete(0, 1); body.insert(0, "xyz"); body.insert(body.length - 1, "x"); }, ["xyzo", "---", "ab|ab", "endx"]]],
];

test.each(KEPT)("[PROSE-61] a caret stays behind its letter when others write %s", (_what, [act, lines]) => {
  const editor = editing(LINES);
  others(editor, act);

  expect(page(editor)).toStrictEqual(lines);
});

const paragraph = (id: string, text: string) => schema.node("textblock", { id, kind: "paragraph" }, schema.text(text));

test("[PROSE-61] a caret at the start of a block stays there when others write there, or add a block before it", () => {
  const editor = editing(["|one", "two"]);
  others(editor, (body) => { body.insert(0, "t"); });
  const written = page(editor);
  others(editor, (body) => { insertBlocks(body, [0, [paragraph("b0", "first")]]); });
  const prepended = page(editor);
  others(editor, (body) => {
    body.insert(6, "x");
    insertBlocks(body, [0, [paragraph("b9", "zero")]]);
  });

  expect([written, prepended, page(editor)]).toStrictEqual([
    ["|tone", "two"],
    ["first", "|tone", "two"],
    ["zero", "first", "|xtone", "two"],
  ]);
});

test("[PROSE-61] a caret behind a letter stays there when others add a block before it and write at it in one update", () => {
  const editor = editing(["one", "a|b"]);
  others(editor, (body) => {
    body.insert(5, "X");
    insertBlocks(body, [0, [paragraph("b0", "first")]]);
  });

  expect(page(editor)).toStrictEqual(["first", "one", "a|Xb"]);
});

test("[PROSE-61] a selected range stays selected when others write beside it", () => {
  const editor = editing(["o|ne |two"]);
  others(editor, (body) => { body.insert(0, "x"); });

  expect(page(editor)).toStrictEqual(["xo|ne |two"]);
});

test("[PROSE-61] when others leave only a divider, it is selected", () => {
  const editor = editing(["a|b"]);
  others(editor, (body) => {
    body.delete(0, body.length);
    insertBlocks(body, [0, [schema.node("divider", { id: "d1" })]]);
  });

  expect(editor.view.state.selection.toJSON()).toMatchObject({ type: "node" });
});

const typistAt = (people: readonly Typist[], at: number): Typist => {
  const person = people[at];
  if (person === undefined) throw new Error(`No person ${at}.`);
  return person;
};

test("[PROSE-19] [PROSE-61] a caret behind an emoji stays outside it when another editor extends it", async () => {
  const doc = await company(1, "👍");
  const [first, second] = [typistAt(doc.people, 0), typistAt(doc.people, 1)];
  placeAt(first, 3);
  placeAt(second, 3);
  second.opened.view.dispatch(second.opened.view.state.tr.insertText("🏾"));
  await doc.rest();
  first.opened.view.dispatch(first.opened.view.state.tr.insertText("X"));
  await doc.rest();

  expect(doc.people.map(seenBy)).toStrictEqual(["👍🏾X", "👍🏾X"]);
});

const firstMarker = (body: Y.Text): Y.Map<unknown> => {
  const marker = runsIn(body)[0]?.marker;
  if (marker === null || marker === undefined) throw new TypeError("No marker.");
  return marker;
};

test("[PROSE-61] pending formatting stays set across a marker-only or text update from others", async () => {
  const editor = editing(["one", "a|b"]);
  press(editor, "Ctrl-b");
  others(editor, (body) => { firstMarker(body).set("kind", "quote"); });
  others(editor, (body) => { body.insert(5, "y"); });
  await type(editor, "x");

  expect(page(editor)).toStrictEqual(["> one", "ax|yb"]);
  expect(spansOf(editor, 1)).toStrictEqual([["a"], ["x", "bold"], ["yb"]]);
});

test("[PROSE-61] a caret stays behind its letter after the text passes through unreadable content", () => {
  const editor = editing(["a|b"]);
  others(editor, (body) => { body.insertEmbed(0, new Y.Array()); });
  others(editor, (body) => { body.insert(2, "X"); });
  others(editor, (body) => { body.delete(0, 1); });

  expect(page(editor)).toStrictEqual(["a|Xb"]);
});

test("[PROSE-61] words that a person brings back with undo come before the caret", () => {
  const editor = editing(["one |two"]);
  const { view } = editor;
  view.dispatch(view.state.tr.delete(2, 5));
  press(editor, "Ctrl-z");

  expect(page(editor)).toStrictEqual(["one |two"]);
});

const PLAYS = Array.from({ length: 12 }, (_each, seed) => seed * 7919 + 3);

test.each(PLAYS)("[PROSE-61] what three people go on typing at one place stays whole, over a bad network and while an agent adds blocks (play %i)", async (seed) => {
  const said = new Map<Typist, string>();
  const goOn = goingOn(said);
  const play = await played({ seed, viewers: [0, 1, 2], turns: 80, turn: turnOf({ agent: [addAsAgent], people: [goOn, goOn, goOn, goOn, changeWay], often: 0.1 }) });
  const [one = "", ...rest] = play.doc.people.map(seenBy);

  expect(rest).toStrictEqual([one, one]);
  expect([...said.values()].filter((words) => !one.includes(words))).toStrictEqual([]);
  expect(await faultsOf(play)).toStrictEqual(NO_FAULTS);
});
