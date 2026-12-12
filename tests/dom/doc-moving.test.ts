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

const typeAt = (opened: Opened, words: string): void => {
  opened.view.dispatch(opened.view.state.tr.insertText(words));
};

/** Two people at a document with some lines, and an agent who edits it. */
const three = async (markdown: string): Promise<{ one: Opened; two: Opened; rest: () => Promise<void>; agent: (op: object) => Promise<string> }> => {
  const doc = await together(2, seeded(5));
  const [one, two] = doc.people;
  if (one === undefined || two === undefined) throw new Error("Nobody opened the document.");
  let edits = 300;
  const agent = (op: object): Promise<string> => asAgent(doc, docEdit((edits += 1), op));
  await agent({ op: "insert", at: { root: true }, side: "end", content: { markdown } });
  await doc.rest();
  return { one: one.opened, two: two.opened, rest: doc.rest, agent };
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

test("[DOC-76] [PROSE-19] a person moves a block that another one types in: no word is lost, and none is there twice", async () => {
  const { one, two, rest } = await bothInFirst();
  const ids = idsIn(one);
  press(one, "Shift-Alt-ArrowDown");
  typeAt(two, "!");
  await rest();

  expect(page(one).map((line) => line.replace("|", ""))).toStrictEqual(page(two).map((line) => line.replace("|", "")));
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
