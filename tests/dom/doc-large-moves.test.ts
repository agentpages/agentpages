import { asAgent, passForYjs, sameYjs, seeded, together, type Typist } from "../support/doc-company.ts";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { linesIn } from "../support/body.ts";
import { press, told } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc, Way } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

type Opened = Typist["opened"];

const MOST = 2000;

/** What a Store takes at once when nothing else is said. */
const MAX_UPDATE_BYTES = 262_144;

/** Paragraphs of words that are nowhere else. */
const paragraphs = (name: string, count: number): string[] =>
  Array.from({ length: count }, (_each, at) => Array.from({ length: 80 }, (_word, word) => `${name}${at}x${word}`).join(" "));

const [MOVED, STAYS] = [paragraphs("m", 6), paragraphs("s", 9)];

type Side = "start" | "end";

const BEFORE: Record<Side, string[]> = { end: [...MOVED, ...STAYS], start: [...STAYS, ...MOVED] };

const AFTER: Record<Side, string[]> = { end: BEFORE.start, start: BEFORE.end };

/**
 * The document once a move is undone in which someone else typed before they saw it. Words typed at the old place, when
 * that is the end of the document, got a paragraph from the Store, which stays when they go back into their blocks.
 */
const BACK: Record<Side, string[]> = { end: BEFORE.end, start: [...BEFORE.start, ""] };

/** The document once such an undo, in which someone typed in what went from the end, is done again. */
const AGAIN: Record<Side, string[]> = { end: [...AFTER.end, ""], start: AFTER.start };

/** Moves the paragraphs to a side of the document, as one change. */
const move = ({ view }: Opened, side: Side): void => {
  const { tr, doc } = view.state;
  const size = MOVED.reduce((sum, words) => sum + words.length + 2, 0);
  const { from, to } = { end: { from: 0, to: doc.content.size }, start: { from: doc.content.size - size, to: 0 } }[side];
  const { content } = doc.slice(from, from + size);
  tr.insert(to, content);
  view.dispatch(tr.delete(tr.mapping.map(from), tr.mapping.map(from + size, -1)));
};

/** What the other person types: each is there once, and in no word of the document. */
const typedOf = (place: string): string => `<${place}>`;

/** Types in the middle of a word of each moved paragraph that a person sees. */
const typeInMoved = ({ view }: Opened, when: string): string[] =>
  MOVED.flatMap((_words, at) => {
    let place = -1;
    view.state.doc.descendants((node, pos) => {
      if (node.isText && node.text?.includes(`m${at}x40 `) === true) place = pos + node.text.indexOf(`m${at}x40 `) + 2;
    });
    if (place === -1) return [];
    const typed = typedOf(`${when}${at}`);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, place)).insertText(typed));
    return [typed];
  });

interface Company {
  doc: LiveDoc<Opened>;
  one: Typist;
  two: Typist;
}

const opened = async (paragraphsOf: readonly string[], maxUpdateBytes = MOST): Promise<Company> => {
  sameYjs(7);
  const doc = await together({ viewers: [0, 1], random: seeded(7), maxUpdateBytes });
  const [one, two] = doc.people;
  if (one === undefined || two === undefined) throw new Error("Nobody opened the document.");
  await inTurn([...paragraphsOf.entries()], ([at, words]) => asAgent(doc, docEdit(700 + at, { op: "insert", at: { root: true }, side: "end", content: { text: words } })));
  await doc.rest();
  return { doc, one, two };
};

const linesOf = ({ opened: { view } }: Typist): string[] => view.state.doc.children.map(({ textContent }) => textContent);

const bare = (lines: readonly string[]): string[] => lines.map((line) => line.replaceAll(/<\w+>/gu, ""));

/** Whether a line is more than what was typed in a paragraph that is gone: that stays, in a line of its own. */
const isOfDocument = (line: string): boolean => line === "" || bare([line]).join("") !== "";

const typedIn = (lines: readonly string[]): string[] => (lines.join("").match(/<\w+>/gu) ?? []).toSorted();

/** The document as both people and the Store have it: without what was typed, and what was. */
const everywhere = async ({ doc, one, two }: Company): Promise<{ lines: string[]; typed: string[] }[]> =>
  [linesOf(one), linesOf(two), linesIn(await doc.stored())].map((lines) => ({ lines: bare(lines.filter(isOfDocument)), typed: typedIn(lines) }));

/** Lets one save after the other arrive, and then no more. */
const droppedAfter = async ({ doc, one }: Company, [saves, way]: [number, Way]): Promise<void> => {
  await inTurn(Array.from({ length: saves }), () => doc.pass(250));
  one.way = way;
};

/** Every save of the move, and of what undoes it, arrives before the last of these drops. */
const SAVES = 8;

const CASES = (["end", "start"] as const).flatMap((side) => (["down", "deaf"] as const).flatMap((way) => [...Array.from({ length: SAVES + 1 }).keys()].map((saves) => ({ side, way, saves }))));

test.each(CASES)("[LIVE-18] [REL-5] [PROSE-19] a move of several saves, to the $side, and its undo are whole when the connection is $way after $saves saves of each", async ({ side, way, saves }) => {
  const company = await opened(BEFORE[side]);
  const { doc, one, two } = company;
  const first = typeInMoved(two.opened, "a");
  passForYjs(1000);
  move(one.opened, side);
  await droppedAfter(company, [saves, way]);
  const second = typeInMoved(two.opened, "b");
  await doc.pass(600);
  await doc.rest();
  const moved = await everywhere(company);
  expect(moved).toStrictEqual(moved.map(() => ({ lines: AFTER[side], typed: [...first, ...second].toSorted() })));
  press(one.opened, "Ctrl-z");
  await droppedAfter(company, [saves, way]);
  const third = typeInMoved(two.opened, "c");
  await doc.pass(600);
  await doc.rest();
  const back = await everywhere(company);
  expect(back).toStrictEqual(back.map(() => ({ lines: BACK[side], typed: [...first, ...second, ...third].toSorted() })));
});

test("[LIVE-12] [LIVE-18] a move arrives in more than one save, and whole before the last drop", async () => {
  const { doc, one } = await opened(BEFORE.end);
  move(one.opened, "end");
  await doc.pass(250);
  expect(linesIn(await doc.stored())).not.toStrictEqual(AFTER.end);
  await inTurn(Array.from({ length: SAVES - 1 }), () => doc.pass(250));
  expect(linesIn(await doc.stored())).toStrictEqual(AFTER.end);
});

test("[LIVE-12] [LIVE-18] a paragraph typed letter by letter, each before the last, comes back by an undo of its deletion", async () => {
  const company = await opened(["first", "stays"]);
  const { doc, one } = company;
  const { view } = one.opened;
  const letters = Array.from({ length: 300 }, (_each, at) => String.fromCodePoint(97 + (at % 26)));
  for (const letter of letters) view.dispatch(view.state.tr.insertText(letter, 1));
  await doc.rest();
  passForYjs(1000);
  view.dispatch(view.state.tr.delete(0, letters.length + "first".length + 2));
  await doc.rest();
  press(one.opened, "Ctrl-z");
  await doc.rest();
  const back = await everywhere(company);
  expect(back).toStrictEqual(back.map(() => ({ lines: [`${letters.toReversed().join("")}first`, "stays"], typed: [] })));
});

test.each([
  { who: "someone typed at the old place", most: MOST, typing: typeInMoved, back: BACK.start },
  { who: "someone typed at the old place", most: MAX_UPDATE_BYTES, typing: typeInMoved, back: BACK.start },
  { who: "nobody typed", most: MOST, typing: () => [], back: BEFORE.start },
  { who: "nobody typed", most: MAX_UPDATE_BYTES, typing: () => [], back: BEFORE.start },
])("[PROSE-13] [PROSE-33] a move from the end that is undone leaves a paragraph of the Store only where it gave one: $who, $most bytes a save", async ({ most, typing, back }) => {
  const company = await opened(BEFORE.start, most);
  const typed = typing(company.two.opened, "a");
  passForYjs(1000);
  move(company.one.opened, "start");
  await company.doc.rest();
  press(company.one.opened, "Ctrl-z");
  await company.doc.rest();
  const all = await everywhere(company);
  expect(all).toStrictEqual(all.map(() => ({ lines: back, typed })));
});

const countIn = (lines: readonly string[], letter: string): number => bare(lines).join("").split(letter).length - 1;

const LETTERS = [...new Set(BEFORE.end.join(""))];

/** The letters that a person or the Store has fewer of than the document. A save may part a word, whose letters are then in two places. */
const missing = async ({ doc, one, two }: Company): Promise<string[][]> =>
  [linesOf(one), linesOf(two), linesIn(await doc.stored())].map((lines) => LETTERS.filter((letter) => countIn(lines, letter) < countIn(BEFORE.end, letter)));

const STOPS = (["end", "start"] as const).flatMap((side) => [...Array.from({ length: SAVES + 1 }).keys()].map((saves) => ({ side, saves })));

test.each(STOPS)("[LIVE-18] [PROSE-19] an undo and a redo of a move to the $side that stop after $saves saves leave every letter in each tab and in the Store, also where another person types", async ({ side, saves }) => {
  const company = await opened(BEFORE[side]);
  const { doc, one, two } = company;
  passForYjs(1000);
  move(one.opened, side);
  await doc.rest();
  const typed: string[] = [];
  const stops = await inTurn([["Ctrl-z", "u"], ["Ctrl-y", "r"]], async ([key = "", when = ""]) => {
    press(one.opened, key);
    const early = typeInMoved(two.opened, when);
    await droppedAfter(company, [saves, "down"]);
    typed.push(...early, ...typeInMoved(two.opened, `${when}x`));
    const stopped = await missing(company);
    await doc.pass(600);
    await doc.rest();
    return { stopped, after: await everywhere(company), all: typed.toSorted() };
  });
  expect(stops.map(({ stopped }) => stopped)).toStrictEqual([[[], [], []], [[], [], []]]);
  expect(stops.map(({ after }) => after.map((has) => has.typed))).toStrictEqual(stops.map(({ after, all }) => after.map(() => all)));
  expect(stops.map(({ after }) => after.map((has) => has.lines))).toStrictEqual([BEFORE, AGAIN].map((lines) => [lines[side], lines[side], lines[side]]));
});

/** Puts the document where the next act is the undo, or the redo, of a move. */
const READY = {
  "Ctrl-z": () => Promise.resolve(),
  "Ctrl-y": async ({ doc, one }: Company): Promise<void> => {
    press(one.opened, "Ctrl-z");
    await doc.rest();
  },
};

/** Limits under which a save ends between letters that are brought back and what says which they are. */
const LATE = [
  { key: "Ctrl-z", after: BEFORE.end, most: 2110, way: "down" },
  { key: "Ctrl-z", after: BEFORE.end, most: 2110, way: "deaf" },
  { key: "Ctrl-y", after: AFTER.end, most: 2225, way: "down" },
  { key: "Ctrl-y", after: AFTER.end, most: 2225, way: "deaf" },
] as const;

test.each(LATE)("[LIVE-18] [REL-5] [PROSE-26] letters that $key brings back are there twice, and then once, when what says so comes in the save after them ($way)", async ({ key, after, most, way }) => {
  const company = await opened(BEFORE.end, most);
  const { doc, one, two } = company;
  passForYjs(1000);
  move(one.opened, "end");
  await doc.rest();
  await READY[key](company);
  press(one.opened, key);
  await droppedAfter(company, [1, way]);
  const stored = linesIn(await doc.stored());
  expect(stored.filter((line, at) => stored.indexOf(line) !== at)).not.toStrictEqual([]);
  const typed = typeInMoved(two.opened, "u");
  await doc.pass(600);
  await doc.rest();
  const all = await everywhere(company);
  expect(all).toStrictEqual(all.map(() => ({ lines: after, typed })));
});

const codeOf = (length: number): string => Array.from({ length }, (_each, at) => `line${at}();`).join("\n");

/** A document that begins with a block of code, which one person moves to the end. */
const codeMoved = async (code: string): Promise<Company> => {
  const company = await opened(["stays", "last"]);
  const { doc, one } = company;
  await asAgent(doc, docEdit(800, { op: "insert", at: { root: true }, side: "start", content: { markdown: `\`\`\`\n${code}\n\`\`\`` } }));
  await doc.rest();
  passForYjs(1000);
  const { view } = one.opened;
  const block = view.state.doc.child(0);
  view.dispatch(view.state.tr.insert(view.state.doc.content.size, block).delete(0, block.nodeSize));
  await doc.rest();
  return company;
};

test("[LIVE-18] [PROSE-19] a large block of code that is moved, and moved back by an undo, leaves no paragraph behind", async () => {
  const code = codeOf(90);
  const company = await codeMoved(code);
  const moved = await everywhere(company);
  expect(moved).toStrictEqual(moved.map(() => ({ lines: ["stays", "last", code], typed: [] })));
  press(company.one.opened, "Ctrl-z");
  await company.doc.rest();
  const back = await everywhere(company);
  expect(back).toStrictEqual(back.map(() => ({ lines: [code, "stays", "last"], typed: [] })));
});

test("[LIVE-18] a block of code that is larger than one save is not moved, and the person is told", async () => {
  const code = codeOf(400);
  const company = await codeMoved(code);
  const all = await everywhere(company);
  expect(told(company.one.opened)).toMatch(/block is too large/u);
  expect(all).toStrictEqual(all.map(() => ({ lines: [code, "stays", "last"], typed: [] })));
});

const longOf = (name: string, words: number): string => Array.from({ length: words }, (_each, at) => `${name}x${at}`).join(" ");

/** Paragraphs that take more than one save to move and to bring back, under the limit that a Store has by itself. */
const LONG = { "one paragraph": [longOf("m0", 20_000)], "six paragraphs": ["m0", "m1", "m2", "m3", "m4", "m5"].map((name) => longOf(name, 4000)) };

/** What passes between one act and the next: all is saved, or nothing yet. */
const PAUSES = { "once it is saved": ({ doc }: Company) => doc.rest(), "at once": () => Promise.resolve() };

const LONG_CASES = (["start", "end"] as const).flatMap((side) =>
  (["one paragraph", "six paragraphs"] as const).flatMap((what) => (["once it is saved", "at once"] as const).map((when) => ({ side, what, when }))));

/** Moves the last or the first blocks to the other side. They go before they come, in one change. */
const moveGone = ({ view }: Opened, { side, count }: { side: Side; count: number }): void => {
  const { tr, doc } = view.state;
  const blocks = side === "end" ? doc.children.slice(0, count) : doc.children.slice(-count);
  const size = blocks.reduce((sum, { nodeSize }) => sum + nodeSize, 0);
  const places = { end: { from: 0, to: doc.content.size - size }, start: { from: doc.content.size - size, to: 0 } }[side];
  view.dispatch(tr.delete(places.from, places.from + size).insert(places.to, blocks));
};

test.each(LONG_CASES)("[LIVE-12] [PROSE-19] a move of $what, larger than one save, to the $side is whole for everyone, $when undone and done again", async ({ side, what, when }) => {
  const [moved, stays] = [LONG[what], STAYS.slice(0, 3)];
  const { before, after } = { end: { before: [...moved, ...stays], after: [...stays, ...moved] }, start: { before: [...stays, ...moved], after: [...moved, ...stays] } }[side];
  const company = await opened(before, MAX_UPDATE_BYTES);
  const placesIn = async (): Promise<string[]> => (await everywhere(company)).map(({ lines }) => lines.map((line) => before.indexOf(line)).join(" "));
  const having = (lines: readonly string[]): string[] => Array.from({ length: 3 }, () => lines.map((line) => before.indexOf(line)).join(" "));
  moveGone(company.one.opened, { side, count: moved.length });
  await PAUSES[when](company);
  passForYjs(1000);
  press(company.one.opened, "Ctrl-z");
  await company.doc.rest();
  expect(await placesIn()).toStrictEqual(having(before));
  press(company.one.opened, "Ctrl-y");
  await PAUSES[when](company);
  expect(linesOf(company.one).map((line) => before.indexOf(line))).toStrictEqual(after.map((line) => before.indexOf(line)));
  await company.doc.rest();
  expect(await placesIn()).toStrictEqual(having(after));
  expect(told(company.one.opened)).toBe("");
});
