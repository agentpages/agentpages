import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { asAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { idsIn, page, press } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";

type Opened = Typist["opened"];

const caretAfter = ({ view }: Opened, words: string): void => {
  let place = 0;
  view.state.doc.forEach((block, pos) => {
    if (block.textContent === words) place = pos + 1 + words.length;
  });
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, place)));
};

/** Removes the block that the caret is in. */
const removeBlockOf = ({ view }: Opened): void => {
  const { $from } = view.state.selection;
  view.dispatch(view.state.tr.delete($from.before(), $from.after()));
};

const typeAt = (opened: Opened, words: string): void => {
  opened.view.dispatch(opened.view.state.tr.insertText(words));
};

/** Two people at a document with some lines, and an agent who edits it. */
const three = async (markdown: string): Promise<{ one: Opened; two: Opened; rest: () => Promise<void>; pass: (ms: number) => Promise<void>; agent: (op: object) => Promise<string> }> => {
  const doc = await together(2, seeded(5));
  const [one, two] = doc.people;
  if (one === undefined || two === undefined) throw new Error("Nobody opened the document.");
  let edits = 300;
  const agent = (op: object): Promise<string> => asAgent(doc, docEdit((edits += 1), op));
  await agent({ op: "insert", at: { root: true }, side: "end", content: { markdown } });
  await doc.rest();
  return { one: one.opened, two: two.opened, rest: doc.rest, pass: doc.pass, agent };
};

/** Two people and a block before a divider. The second one has their caret in it. */
const beforeDivider = async (): ReturnType<typeof three> => {
  const company = await three("one\n\ntwo\n\n---");
  caretAfter(company.two, "two");
  return company;
};

/** Both people with their carets after the first of three blocks. */
const bothInFirst = async (): ReturnType<typeof three> => {
  const company = await three("one\n\ntwo\n\nthree");
  caretAfter(company.one, "one");
  caretAfter(company.two, "one");
  return company;
};

test("[PROSE-33] the caret of a person goes with the block that an agent moves, and what they type next is in it", async () => {
  const { one, rest, agent } = await three("one\n\ntwo\n\nthree");
  caretAfter(one, "one");
  await agent({ op: "move", target: { blocks: idsIn(one).slice(0, 1) }, at: { root: true }, side: "end" });
  await rest();
  typeAt(one, "!");

  expect(page(one)).toStrictEqual(["two", "three", "one!|"]);
});

test("[PROSE-33] the caret of a person stays in the half that they are in when an agent splits their block", async () => {
  const { one, rest, agent } = await three("one two");
  caretAfter(one, "one two");
  await agent({ op: "split", target: { find: "one" } });
  await rest();

  expect(page(one).slice(-2)).toStrictEqual(["one", "two|"]);
});

/** The lines that a person sees, without the caret. */
const linesOf = (opened: Opened): string[] => page(opened).map((line) => line.replace("|", ""));

test("[DOC-76] [PROSE-19] a person moves a block that another one types in: no word is lost, and none is there twice", async () => {
  const { one, two, rest } = await bothInFirst();
  const ids = idsIn(one);
  press(one, "Shift-Alt-ArrowDown");
  typeAt(two, "!");
  await rest();

  expect(linesOf(one)).toStrictEqual(linesOf(two));
  expect(one.view.state.doc.textContent).toBe("!twoonethree");
  expect(idsIn(one).toSorted()).toStrictEqual(ids.toSorted());
});

test("[DOC-76] [PROSE-19] two people who move one block leave its words there once, and undo puts them back", async () => {
  const { one, two, rest } = await bothInFirst();
  press(one, "Shift-Alt-ArrowDown");
  press(two, "Shift-Alt-ArrowDown");
  press(two, "Shift-Alt-ArrowDown");
  await rest();
  const both = one.view.state.doc.textContent;
  press(one, "Ctrl-z");
  press(two, "Ctrl-z");
  await rest();

  expect([both.length, both.match(/one/gu)?.length]).toStrictEqual([11, 1]);
  expect(one.view.state.doc.textContent.match(/one/gu)).toHaveLength(1);
});

test("[PROSE-33] [PROSE-19] two people who move one block to two places, and an agent who moves it to a third, all see its words in one place and no id twice", async () => {
  const { one, two, rest, agent } = await bothInFirst();
  press(one, "Shift-Alt-ArrowDown");
  press(two, "Shift-Alt-ArrowDown");
  press(two, "Shift-Alt-ArrowDown");
  await agent({ op: "move", target: { blocks: idsIn(one).slice(1, 2) }, at: { root: true }, side: "end" });
  await rest();

  expect(linesOf(one)).toStrictEqual(linesOf(two));
  expect(linesOf(one).filter((line) => line !== "").toSorted()).toStrictEqual(["one", "three", "two"]);
  expect(new Set(idsIn(one)).size).toBe(idsIn(one).length);
});

test("[PROSE-33] [PROSE-19] a block that one person makes a heading while another moves it has its words once, for both", async () => {
  const { one, two, rest } = await bothInFirst();
  press(one, "Shift-Alt-ArrowDown");
  press(two, "Ctrl-Alt-2");
  await rest();

  const words = linesOf(one).join("\n");

  expect([words.match(/one/gu)?.length, words]).toStrictEqual([1, linesOf(two).join("\n")]);
  expect(idsIn(one)).toStrictEqual([...new Set(idsIn(two))]);
});

test("[PROSE-13] words typed in a block before a divider while another person removes that block stand alone at once", async () => {
  const { one, two, rest, pass } = await beforeDivider();
  removeBlockOf(two);
  await pass(600);
  one.view.dispatch(one.view.state.tr.insertText("!", one.view.state.doc.child(0).nodeSize + 1));
  await pass(100);

  expect(linesOf(one)).toStrictEqual(["one", "!", "---"]);

  await rest();

  expect(linesOf(two)).toStrictEqual(linesOf(one));
});
