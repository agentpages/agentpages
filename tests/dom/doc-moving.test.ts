import { runsIn } from "@agentpages/prose";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { textIn } from "../support/body.ts";
import { asAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { idsIn, mounted, page, press, reset } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import { blocksOf, type Kept, kept, mergedInto } from "../support/prose-live.ts";
import { write } from "../support/written.ts";
import * as Y from "yjs";

type Opened = Typist["opened"];

/** How long a host waits before it asks again what is new (HOST-18). */
const SPACING_MS = 1000;

/** Less than it takes until a change is saved. Whoever changes something so long before their host asks sees what others did first. */
const UNSAVED_MS = 100;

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
  const doc = await together({ viewers: [0, 1], random: seeded(5) });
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
  await pass(SPACING_MS - UNSAVED_MS);
  one.view.dispatch(one.view.state.tr.insertText("!", one.view.state.doc.child(0).nodeSize + 1));
  await pass(UNSAVED_MS);

  expect(linesOf(one)).toStrictEqual(["one", "!", "---"]);

  await rest();

  expect(linesOf(two)).toStrictEqual(linesOf(one));
});

/** Drags a block to another place, as the editor does with what a person drops. */
const drop = ({ view }: Opened, [words, at]: [string, number]): void => {
  const { doc } = view.state;
  const from = doc.children.findIndex(({ textContent }) => textContent === words);
  const sizeOf = (blocks: typeof doc.children): number => blocks.reduce((sum, { nodeSize }) => sum + nodeSize, 0);
  const start = sizeOf(doc.children.slice(0, from));
  const edit = view.state.tr.delete(start, start + doc.child(from).nodeSize);
  view.dispatch(edit.insert(sizeOf(edit.doc.children.slice(0, at)), doc.child(from)));
};

test("[PROSE-19] [PROSE-26] a block that two people drop in two places is there once, with its id", async () => {
  const { one, two, rest } = await bothInFirst();
  const ids = idsIn(one);
  drop(one, ["one", 1]);
  drop(two, ["one", 2]);
  await rest();

  expect([linesOf(one), idsIn(one).toSorted()]).toStrictEqual([["two", "one", "three"], ids.toSorted()]);
  expect(linesOf(two)).toStrictEqual(linesOf(one));
});

test("[PROSE-19] [PROSE-26] the only block of a document that one person drops while another moves it is there once", async () => {
  const { one, two, rest } = await three("one");
  drop(one, ["one", 0]);
  drop(two, ["one", 1]);
  await rest();

  expect(linesOf(one).filter((line) => line !== "")).toStrictEqual(["one"]);
  expect(linesOf(two)).toStrictEqual(linesOf(one));
});

test("[PROSE-13] [PROSE-19] words typed into one of two copies of a block are in a block of their own when that copy goes", async () => {
  const { one, two, rest, agent } = await three("one\n\ntwo\n\n---");
  drop(one, ["one", 1]);
  drop(two, ["one", 1]);
  caretAfter(two, "one");
  typeAt(two, "!");
  await rest();
  await agent({ op: "insert", at: { root: true }, side: "end", content: { markdown: "end" } });
  await rest();

  expect(linesOf(one).join("\n").match(/one|two|!|end/gu)?.toSorted()).toStrictEqual(["!", "end", "one", "two"]);
  expect(idsIn(one)).toStrictEqual([...new Set(idsIn(two))]);
  expect(idsIn(one)).not.toContain("");
});

test("[PROSE-19] a block that one person moved and another moved on is there once, where that one put it, when the first undoes their move", async () => {
  const company = await bothInFirst();
  drop(company.one, ["one", 1]);
  await company.rest();
  drop(company.two, ["one", 2]);
  await company.rest();
  press(company.one, "Ctrl-z");
  await company.rest();

  expect(linesOf(company.one)).toStrictEqual(["two", "three", "one"]);
  expect(linesOf(company.two)).toStrictEqual(linesOf(company.one));
});

/** A block that two people move: the first one sees it twice until the Store has their move too. */
const seenTwice = async (): ReturnType<typeof three> => {
  const company = await bothInFirst();
  drop(company.two, ["one", 2]);
  await company.pass(SPACING_MS - UNSAVED_MS);
  drop(company.one, ["one", 1]);
  await company.pass(UNSAVED_MS);
  expect(linesOf(company.one)).toStrictEqual(["two", "one", "three", "one"]);
  return company;
};

test("[PROSE-19] a person who removes a block that they see twice removes every copy of it at once", async () => {
  const { one, two, rest } = await seenTwice();
  caretAfter(one, "one");
  removeBlockOf(one);

  expect(linesOf(one)).toStrictEqual(["two", "three"]);

  await rest();

  expect([linesOf(one), linesOf(two)]).toStrictEqual([["two", "three"], ["two", "three"]]);
});

test("[PROSE-19] [PROSE-14] a person who deletes letters that they see twice and splits their block at once has one page with everyone", async () => {
  const { one, two, rest } = await seenTwice();
  const { view } = one;
  const last = view.state.doc.content.size;
  view.dispatch(view.state.tr.split(last - 1).delete(6, 8));
  typeAt(one, "!");
  await rest();

  expect(linesOf(two)).toStrictEqual(linesOf(one));
  expect(new Set(idsIn(one)).size).toBe(idsIn(one).length);
  expect(linesOf(one).join("")).toBe("!twoethree");
});

/** A document of three blocks, of which the first two have one id: the Store did not give the second another one yet. */
const withOneIdTwice = (): Kept => {
  const yjs = new Y.Doc();
  write(textIn(yjs), ["one", "two", "three"]);
  for (const { marker } of runsIn(textIn(yjs)).slice(0, 2)) marker?.set("id", "b1");
  return { ...kept(), parts: [Y.encodeStateAsUpdate(yjs)] };
};

/** What a person sends who moves the first two blocks of a document past the third. */
const movedFirstTwo = ({ parts }: Kept): Uint8Array => {
  const editor = mounted();
  parts.forEach((part) => { Y.applyUpdate(editor.stored, part); });
  reset(editor);
  const { view } = editor;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, view.state.doc.child(0).nodeSize + 1)));
  press(editor, "Shift-Alt-ArrowDown");
  editor.flush();
  return Y.mergeUpdates(editor.sent.map(({ update }) => update));
};

test("[PROSE-19] two blocks that have one id for now, and that two people move together at once, have their words once", () => {
  const document = withOneIdTwice();
  const moves = [movedFirstTwo(document), movedFirstTwo(document)];
  moves.forEach((move) => { mergedInto(document, move); });

  expect(blocksOf(document)).toStrictEqual(["three", "one", "two"]);
});
