import { asAgent, passForYjs, sameYjs, seeded, together, type Typist } from "../support/doc-company.ts";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { linesIn } from "../support/body.ts";
import { press } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

interface Company {
  doc: LiveDoc<Typist["opened"]>;
  one: Typist;
  two: Typist;
}

const opened = async (): Promise<Company> => {
  sameYjs(3);
  const doc = await together({ viewers: [0, 1], random: seeded(3) });
  const [one, two] = doc.people;
  if (one === undefined || two === undefined) throw new Error("Nobody opened the document.");
  await asAgent(doc, docEdit(900, { op: "insert", at: { root: true }, side: "end", content: { markdown: "first\n\nsecond\n\nthird" } }));
  await doc.rest();
  passForYjs(1000);
  return { doc, one, two };
};

const linesOf = ({ opened: { view } }: Typist): string[] => view.state.doc.children.map(({ textContent }) => textContent);

const everywhere = async ({ doc, one, two }: Company): Promise<string[][]> => [linesOf(one), linesOf(two), linesIn(await doc.stored())];

const same = (lines: readonly string[]): (readonly string[])[] => [lines, lines, lines];

/** Moves the block that begins with some words before the one at a place of the others. */
const move = ({ opened: { view } }: Typist, [words, to]: [string, number]): void => {
  const { tr, doc } = view.state;
  const at = doc.children.findIndex(({ textContent }) => textContent.startsWith(words));
  const posOf = (end: number, blocks = doc.children): number => blocks.slice(0, end).reduce((sum, { nodeSize }) => sum + nodeSize, 0);
  tr.delete(posOf(at), posOf(at + 1));
  view.dispatch(tr.insert(posOf(to, doc.children.toSpliced(at, 1)), doc.child(at)));
};

const typeFirst = ({ opened: { view } }: Typist, words: string): void => {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6)).insertText(words));
};

/** Presses keys one after the other, and lets some time pass after each. */
const pressed = (company: Company, [keys, ms]: [readonly string[], number]): Promise<void[]> =>
  inTurn([...keys], async (key) => {
    press(company.one.opened, key);
    passForYjs(1000);
    await company.doc.pass(ms);
  });

/** The first person moves the first block to the end, and the second one puts it in the middle before they see that. The Store leaves the one in the middle. */
const bothMoved = async (): Promise<Company> => {
  const company = await opened();
  const { doc, one, two } = company;
  move(one, ["first", 2]);
  move(two, ["first", 1]);
  await doc.rest();
  passForYjs(1000);
  return company;
};

test.each([{ ms: 0 }, { ms: 250 }, { ms: 300 }, { ms: 2000 }])("[PROSE-19] an undo of a move leaves a block where someone else has put it since, and so does the redo after it ($ms ms later)", async ({ ms }) => {
  const company = await bothMoved();
  const start = await everywhere(company);
  await pressed(company, [["Ctrl-z", "Ctrl-y"], ms]);
  await company.doc.rest();
  expect([start, await everywhere(company)]).toStrictEqual([same(linesOf(company.two)), start]);
  await pressed(company, [["Ctrl-z"], ms]);
  await company.doc.rest();
  expect(await everywhere(company)).toStrictEqual(start);
});

test("[PROSE-19] an undo of typing takes the words from where someone else has moved them, and nothing that others wrote there", async () => {
  const company = await opened();
  const { doc, one, two } = company;
  typeFirst(one, " words");
  await doc.rest();
  typeFirst(two, " more");
  move(two, ["first", 2]);
  await doc.rest();
  expect(await everywhere(company)).toStrictEqual(same(["second", "third", "first more words"]));
  await pressed(company, [["Ctrl-z"], 0]);
  await doc.rest();
  expect(await everywhere(company)).toStrictEqual(same(["second", "third", "first more"]));
});

test("[PROSE-19] an undo of typing that was undone and done again takes the words from where someone else has moved them", async () => {
  const company = await opened();
  const { doc, one, two } = company;
  typeFirst(one, " words");
  await doc.rest();
  await pressed(company, [["Ctrl-z", "Ctrl-y"], 2000]);
  await doc.rest();
  move(two, ["first", 2]);
  await doc.rest();
  expect(await everywhere(company)).toStrictEqual(same(["second", "third", "first words"]));
  await pressed(company, [["Ctrl-z"], 0]);
  await doc.rest();
  expect(await everywhere(company)).toStrictEqual(same(["second", "third", "first"]));
});
