import type { Transaction } from "prosemirror-state";
import { expect, test } from "vitest";
import { click } from "../support/doc-caret.ts";
import { asAgent, readByAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { press, told } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

interface Page {
  doc: LiveDoc<Typist["opened"]>;
  person: Typist;
}

/** Lets a change of several saves reach the Store. */
const settled = async ({ doc }: Page): Promise<void> => {
  await doc.rest();
  await doc.rest();
};

/** A document in a Store that takes few bytes at once, in which the first person suggests. */
const suggesting = async (): Promise<Page> => {
  const doc = await together({ viewers: [0, 1], random: seeded(3), maxUpdateBytes: 20_000 });
  const [person] = doc.people;
  if (person === undefined) throw new Error("Nobody came.");
  await asAgent(doc, docEdit(4001, { op: "insert", at: { root: true }, side: "end", content: { text: "Before." } }));
  await doc.rest();
  click(person.opened, "Suggesting");
  await doc.rest();
  return { doc, person };
};

const WORDS = "long words ".repeat(40);

type Change = (edit: Transaction) => Transaction;

const blocksAdded: Change = (edit) => {
  const { content, type: { schema } } = edit.doc;
  return edit.insert(content.size, Array.from({ length: 100 }, () => schema.node("textblock", null, schema.text(WORDS))));
};

const lettersTyped: Change = (edit) => edit.insertText(WORDS.repeat(100), 1);

const make = ({ person: { opened: { view } } }: Page, change: Change): void => { view.dispatch(change(view.state.tr)); };

const countOf = (some: string): number => some.split("long").length - 1;

/** How many of the suggested words the Store has, and how many of them do not look suggested. */
const wordsIn = async ({ doc }: Page): Promise<{ words: number; bare: number }> => {
  const text = await readByAgent(doc);
  return { words: countOf(text), bare: countOf(text.replaceAll(/<ins [^>]*>[^<]*<\/ins>/gu, "")) };
};

/** Lets so many saves arrive, and then loses the connection for a while. Returns what the Store has then. */
const cutAfter = async (page: Page, saves: number): Promise<{ words: number; bare: number }> => {
  await inTurn(Array.from({ length: saves }), () => page.doc.pass(260));
  page.person.way = "down";
  await page.doc.pass(5000);
  return wordsIn(page);
};

const ALL = { words: 4000, bare: 0 };

/** Takes back what the person did, and then brings it back. */
const takenAndBack = async (page: Page): Promise<void> => {
  await settled(page);
  press(page.person.opened, "Ctrl-z");
  await settled(page);
  press(page.person.opened, "Ctrl-y");
};

const nothing = (): Promise<void> => Promise.resolve();

const CUTS = [
  ...[1, 2, 3].flatMap((saves) => [
    { saves, name: "blocks that someone suggests", change: blocksAdded, after: nothing },
    { saves, name: "suggested blocks that someone brings back", change: blocksAdded, after: takenAndBack },
  ]),
  ...[1, 2].flatMap((saves) => [
    { saves, name: "letters of one block that someone suggests", change: lettersTyped, after: nothing },
    { saves, name: "suggested letters of one block that someone brings back", change: lettersTyped, after: takenAndBack },
  ]),
];

test.each(CUTS)(
  "[PROSE-47] [LIVE-18] when the connection is lost after save $saves of many $name, what arrived is a smaller suggestion, and the rest follows",
  async ({ saves, change, after }) => {
    const page = await suggesting();
    make(page, change);
    await after(page);
    const part = await cutAfter(page, saves);
    await settled(page);

    expect(part.bare).toBe(0);
    expect(part.words).toBeGreaterThan(0);
    expect(part.words).toBeLessThan(ALL.words);
    expect(await wordsIn(page)).toStrictEqual(ALL);
    expect(page.doc.people.map(({ opened }) => told(opened))).toStrictEqual(["", ""]);
  },
);

test("[PROSE-48] [LIVE-18] a person is told of a decision that is too large to be undone in one save, and nothing is decided", async () => {
  const page = await suggesting();
  make(page, blocksAdded);
  await settled(page);
  const { opened } = page.person;
  const before = opened.view.state.doc;
  click(opened, "Reject all");
  const notice = told(opened);
  await page.doc.rest();

  expect(opened.view.state.doc).toBe(before);
  expect(notice).toMatch(/decision is too large/u);
  expect(await wordsIn(page)).toStrictEqual(ALL);
});
