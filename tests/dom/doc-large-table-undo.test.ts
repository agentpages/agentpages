import { movePart, type Opened, type Pair, pairOn, passForYjs, type Side } from "../support/doc-pair.ts";
import { expect, test } from "vitest";
import { linesIn } from "../support/body.ts";
import { press, told } from "../support/doc-editor.ts";
import { inTurn } from "../support/store.ts";

const ROWS = Array.from({ length: 24 }, (_each, at) => String.fromCodePoint(0x4e_00 + at));

/** More paragraphs than the table has, so that it is the table that moves past them. */
const PAST = Array.from({ length: 70 }, (_each, at) => `p${at}`).join("\n\n");

const MARKDOWN = `${PAST}\n\n| top | x |\n|---|---|\n${ROWS.map((name) => `| ${name} | y |`).join("\n")}\n\n${PAST}`;

const opened = async (): Promise<Pair> => {
  const pair = await pairOn([{ markdown: MARKDOWN }], { seed: 7, maxUpdateBytes: 5000 });
  passForYjs(1000);
  return pair;
};

/** Moves the table before all else, or after it. */
const move = (editor: Opened, side: Side): void => {
  const { children } = editor.view.state.doc;
  const at = children.findIndex(({ type }) => type.name === "table");
  const from = children.slice(0, at).reduce((sum, { nodeSize }) => sum + nodeSize, 0);
  movePart(editor, { from, size: children[at]?.nodeSize ?? 0, side });
};

/** Types in the last row that a person sees. */
const typeInRow = ({ view }: Opened, typed: string): void => {
  let place = 0;
  view.state.doc.descendants((node, pos) => {
    if (node.isText && ROWS.some((name) => node.textContent.startsWith(name))) place = pos + 1;
  });
  view.dispatch(view.state.tr.insertText(typed, place));
};

/** What a person or the Store has of the document, as one text. */
const everywhere = async ({ doc, one, two }: Pair): Promise<string[]> =>
  [one, two].map(({ opened: { view } }) => view.state.doc.textContent).concat(linesIn(await doc.stored()).join(""));

const countOf = (text: string, letter: string): number => text.split(letter).length - 1;

const CASES = (["start", "end"] as const).flatMap((side) => (["Ctrl-z", "Ctrl-y"] as const).flatMap((key) => [...Array.from({ length: 9 }).keys()].map((saves) => ({ side, key, saves }))));

test.each(CASES)("[LIVE-18] [PROSE-19] [PROSE-46] no letter of a large table is missing in a tab or the Store when the $key of its move to the $side stops after $saves saves and another person types", async ({ side, key, saves }) => {
  const company = await opened();
  const { doc, one, two } = company;
  move(one.opened, side);
  await doc.rest();
  await inTurn({ "Ctrl-z": [], "Ctrl-y": ["Ctrl-z"] }[key], async (first) => {
    press(one.opened, first);
    await doc.rest();
  });
  press(one.opened, key);
  await inTurn(Array.from({ length: saves }), () => doc.pass(250));
  one.way = "down";
  typeInRow(two.opened, "<t>");
  const stopped = await everywhere(company);
  expect(stopped.map((text) => ROWS.filter((name) => countOf(text, name) === 0))).toStrictEqual([[], [], []]);
  await doc.pass(600);
  await doc.rest();
  const all = await everywhere(company);
  expect(all.map((text) => [...ROWS, "<t>"].filter((name) => countOf(text, name) !== 1))).toStrictEqual([[], [], []]);
  await doc.pass(10_000);
  expect(told(one.opened)).toBe("");
});

test.each(["start", "end"] as const)("[LIVE-18] [PROSE-46] a table that moves past more than it holds, to the %s, takes several saves", async (side) => {
  const company = await opened();
  const { doc, one } = company;
  const before = linesIn(await doc.stored());
  move(one.opened, side);
  await doc.pass(250);
  const [first, after] = [linesIn(await doc.stored()), one.opened.view.state.doc.textContent];
  await doc.rest();
  expect([first.join("") === before.join(""), first.join("") === after, linesIn(await doc.stored()).join("") === after]).toStrictEqual([false, false, true]);
});
