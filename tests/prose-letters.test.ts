import { blocksIn, schema } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import type { DocOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { writeEdit } from "./support/body.ts";
import { blocksOf, doneBy, editedIn, idsOf, type Kept, letterIds, mergedInto, personAt, readText, removeBlock, typedIn, writtenAs } from "./support/prose-live.ts";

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
  const person = personAt(document);
  removeBlock(person.text, 0);
  person.history.undo();
  edited(document, moveFirst);
  person.save();

  expect(blocksOf(document).filter((line) => line.includes("one"))).toHaveLength(1);
});

test("[PROSE-33] a letter typed before the same one is another, and that one keeps its id", () => {
  const document = writtenAs("a  b");
  const before = letterIds(document, 0);
  mergedInto(document, doneBy(document, (text) => { writeEdit(text, new Transform(schema.node("doc", null, blocksIn(text))).insert(2, schema.text(" "))); }));
  const after = letterIds(document, 0);

  expect(after.filter((id) => before.includes(id))).toStrictEqual(before);
  expect(before).not.toContain(after[1]);
});

/** The letters that an agent leaves what they were to Yjs when it makes a line another one, and a dot for each that it writes. */
const keptOf = (was: string, now: string): string => {
  const document = writtenAs(was);
  const before = new Set(letterIds(document, 0));
  editedIn(document, { op: "replace", target: { find: was }, content: { text: now } });
  const units = letterIds(document, 0).map((id, at) => (before.has(id) ? now.charAt(at) : "."));
  expect(blocksOf(document)).toStrictEqual([now]);
  return units.join("");
};

test.each([
  ["reading it", "editing it", "....ing it"],
  ["one two three", "one 2 three 4", "one . three.."],
  ["a1_b c", "b1_a c", ".... c"],
  ["aab", "ab", "ab"],
  ["ab", "aab", "a.b"],
  ["\u{4E00}\u{4E8C}\u{4E09}", "\u{4E8C}\u{4E00}\u{4E09}", "\u{4E8C}.\u{4E09}"],
  ["so  far", "so far", "so far"],
])("[PROSE-15] %j made %j keeps the words that stay, and of a word what it starts and ends with", (...[was, now, kept]) => {
  expect(keptOf(was, now)).toBe(kept);
});

test.each([
  ["\u{1F300}", "\u{1F301}"],
  ["\u{1F468}‍\u{1F469}‍\u{1F467}", "\u{1F468}‍\u{1F469}‍\u{1F466}"],
  ["é", "è"],
])("[PROSE-19] a letter of many code units, %s, is written whole in the place of another", (was, now) => {
  expect(keptOf(`a ${was} b`, `a ${now} b`)).toBe(`a ${".".repeat(now.length)} b`);
});

test("[PROSE-19] an emoji that an agent changes while a person types in its line stays whole", () => {
  const document = writtenAs("a \u{1F300} b");
  const update = doneBy(document, (text) => { text.insert(0, "x"); });
  editedIn(document, { op: "replace", target: { find: "\u{1F300}" }, content: { text: "\u{1F301}" } });
  mergedInto(document, update);

  expect(readText(document)).toContain("xa \u{1F301} b");
});

test("[PROSE-15] words that an agent makes bold are, and the ones between them are not", () => {
  const document = writtenAs("one two three");
  const before = letterIds(document, 0);
  editedIn(document, { op: "replace", target: { find: "one two three" }, content: { markdown: "**one** two **three**" } });

  expect(readText(document)).toContain("**one** two **three**");
  expect(letterIds(document, 0)).toStrictEqual(before);
});
