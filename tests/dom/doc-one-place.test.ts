import { insertBlocks, runsIn, schema } from "@agentpages/prose";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { asAgent, sameYjs, seeded, together, type Typist } from "../support/doc-company.ts";
import { editing, others, page, press, spansOf, type } from "../support/doc-editor.ts";
import { addAsAgent, changeWay, goingOn, NOTHING, playOf, turnOf, wrongIn } from "../support/doc-play.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

type Company = LiveDoc<Typist["opened"]>;

/** What two people type, in which many letters are the same. */
const SAID = ["one too ", "two one "] as const;

const TURNS = Array.from(SAID[0]).flatMap((_, at) => SAID.map((said, person) => ({ person, letter: said.charAt(at) })));

const company = async (seed: number, markdown: string): Promise<Company> => {
  sameYjs(seed);
  const doc = await together([0, 1], seeded(seed));
  await asAgent(doc, docEdit(700, { op: "insert", at: { root: true }, side: "end", content: { markdown } }));
  await doc.rest();
  return doc;
};

const typistAt = (people: readonly Typist[], at: number): Typist => {
  const person = people[at];
  if (person === undefined) throw new Error(`No person ${at}.`);
  return person;
};

const placeAt = ({ opened: { view } }: Typist, pos: number): void => {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
};

const linesOf = ({ opened: { view } }: Typist): string => view.state.doc.children.map((block) => block.textContent).join("\n");

const linesOfCount = (people: readonly Typist[], count: number): [string, ...string[]] => {
  const [one, ...rest] = people.map(linesOf);
  if (people.length !== count || one === undefined) throw new Error(`Expected ${count} people, got ${people.length}.`);
  return [one, ...rest];
};

const pairOf = (people: readonly Typist[]): [string, string] => {
  const [one, other] = linesOfCount(people, 2);
  if (other === undefined) throw new Error("Expected two people.");
  return [one, other];
};

/** Two people type their words letter by letter in turns, each from where their caret is. */
const typedInTurns = async (doc: Company, between: number): Promise<[string, string]> => {
  await inTurn(TURNS, async ({ person, letter }) => {
    const { view } = typistAt(doc.people, person).opened;
    view.dispatch(view.state.tr.insertText(letter));
    await doc.pass(between);
  });
  await doc.rest();
  return pairOf(doc.people);
};

/** Some words that hold what two people said whole, whoever is first. */
const whole = (words: string): string[] => [SAID, SAID.toReversed()].map((said) => words.replace("|", said.join("")));

const PLACES = [["the end", "we won|"], ["the start", "|one by one"], ["the middle", "we o|one by one"]] as const;

const CASES = PLACES.flatMap(([where, words]) => [1, 2, 3, 4].flatMap((seed) => [0, 300, 700].map((between) => ({ where, words, seed, between }))));

test.each(CASES)("[PROSE-61] what two people type in turns at $where of a block stays whole, with $between ms between two letters (seed $seed)", async ({ words, seed, between }) => {
  const doc = await company(seed, words.replace("|", ""));
  doc.people.forEach((person) => { placeAt(person, words.indexOf("|") + 1); });
  const [one, other] = await typedInTurns(doc, between);

  expect(other).toBe(one);
  expect(whole(words)).toContain(one);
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
  const [one, other] = await typedInTurns(doc, 300);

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

  expect(editor.view.state.selection).toBeInstanceOf(NodeSelection);
});

test("[PROSE-19] [PROSE-61] a caret behind an emoji stays outside it when another editor extends it", async () => {
  const doc = await company(1, "👍");
  const [first, second] = [typistAt(doc.people, 0), typistAt(doc.people, 1)];
  placeAt(first, 3);
  placeAt(second, 3);
  second.opened.view.dispatch(second.opened.view.state.tr.insertText("🏾"));
  await doc.rest();
  first.opened.view.dispatch(first.opened.view.state.tr.insertText("X"));
  await doc.rest();

  expect(pairOf(doc.people)).toStrictEqual(["👍🏾X", "👍🏾X"]);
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
  const play = await playOf(seed, { viewers: [0, 1, 2], turns: 80, turn: turnOf({ agent: [addAsAgent], people: [goOn, goOn, goOn, goOn, changeWay], often: 0.1 }) });
  const [one, ...rest] = linesOfCount(play.doc.people, 3);

  expect(rest).toStrictEqual([one, one]);
  expect([...said.values()].filter((words) => !one.includes(words))).toStrictEqual([]);
  expect(await wrongIn(play)).toStrictEqual(NOTHING);
});
