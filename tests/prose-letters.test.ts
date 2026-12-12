import type { DocOp } from "@agentpages/protocol";
import { proseModel, sayRedone, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, editedIn, idsOf, type Kept, letterIds, mergedInto, removeBlock, typedIn, writtenAs } from "./support/prose-live.ts";

const lettersIn = (document: Kept): string[] => idsOf(document).flatMap((_id, at) => letterIds(document, at));

/** What an edit of a document of blocks `a0`, `a1` and so on does, whose ids the Store gave. */
const edited = (document: Kept, op: (ids: string[]) => DocOp): Kept => {
  editedIn(document, op(idsOf(document)));
  return document;
};

const name = (ids: readonly string[], at: number): string => ids[at] ?? "none";

test.each<[string, (ids: string[]) => DocOp, string[], string[]]>([
  ["split", () => ({ op: "split", target: { find: "two" } }), ["one two", "three", "- four"], [" "]],
  ["join", (ids) => ({ op: "join", target: { blocks: ids } }), ["one two three four"], []],
  ["set", (ids) => ({ op: "set", target: { blocks: ids }, kind: "quote", align: "center" }), ["align=center > one two three", "align=center > four"], []],
  ["format", () => ({ op: "format", target: { find: "two three" }, bold: true, color: "red" }), ["one two three", "- four"], []],
  ["move into the block before", (ids) => ({ op: "move", target: { blocks: [name(ids, 1)] }, at: { blocks: [name(ids, 0)] }, side: "after" }), ["one two three", "- four"], []],
])("[PROSE-33] [PROSE-19] a %s writes no letter again that the document holds", (...[, op, shape, gone]) => {
  const document = writtenAs("one two three\n\n- four");
  const before = lettersIn(document);
  const after = lettersIn(edited(document, op));

  expect(blocksOf(document)).toStrictEqual(shape);
  expect(before.filter((id) => !after.includes(id))).toHaveLength(gone.length);
});

/** The blocks after an edit that a person did not see when they typed in the first one. */
const typing = (op: (ids: string[]) => DocOp): string[] => {
  const document = writtenAs("one two three\n\nfour");
  const typed = typedIn(document, [0, (letters) => { letters.insert(11, "x"); }]);
  edited(document, op);
  mergedInto(document, typed);
  return blocksOf(document);
};

test("[PROSE-33] a person who types in a block while an agent splits it, joins it or changes its kind has their words where they typed them", () => {
  expect(typing(() => ({ op: "split", target: { find: "one" } }))).toStrictEqual(["one", "two thrxee", "four"]);
  expect(typing((ids) => ({ op: "join", target: { blocks: ids } }))).toStrictEqual(["one two thrxee four"]);
  expect(typing(() => ({ op: "set", target: { find: "one" }, level: 2 }))).toStrictEqual(["## one two thrxee", "four"]);
});

const moveFirst = (ids: string[]): DocOp => ({ op: "move", target: { blocks: [name(ids, 0)] }, at: { blocks: [name(ids, 2)] }, side: "after" });

test("[PROSE-33] a move writes only the letters of the blocks that move, and what a person types there meanwhile begins the block after", () => {
  const document = writtenAs("one\n\ntwo\n\nthree");
  const [typed, kept] = [typedIn(document, [0, (letters) => { letters.insert(3, " more "); }]), [letterIds(document, 1), letterIds(document, 2)]];
  edited(document, moveFirst);

  expect([letterIds(document, 0), letterIds(document, 1)]).toStrictEqual(kept);
  mergedInto(document, typed);
  expect(blocksOf(document)).toStrictEqual(["more two", "three", "one"]);
});

test("[PROSE-33] [PROSE-19] words that a person takes away and brings back while an agent moves their block are there once", () => {
  const document = writtenAs("one\n\ntwo\n\nthree");
  const person = docFrom(proseModel.state(document));
  const text = person.getText(TEXT);
  const history = new Y.UndoManager(text);
  history.on("stack-item-popped", ({ stackItem }) => { sayRedone(text, stackItem); });
  removeBlock(text, 0);
  history.undo();
  edited(document, moveFirst);
  mergedInto(document, Y.encodeStateAsUpdate(person, Y.encodeStateVector(docFrom(proseModel.state(document)))));

  expect(blocksOf(document).filter((line) => line.includes("one"))).toHaveLength(1);
});
