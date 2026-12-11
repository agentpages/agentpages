import type { LiveDocument } from "@agentpages/protocol";
import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { NAMES } from "./support/prose.ts";
import { addTexts, blocksOf, changeIn, doneBy, editedIn, idsOf, kept, letterIds, mergedInto, noticesOf, readText, refusalOf, save, typedIn, wordsIn, worked, writtenAs } from "./support/prose-live.ts";

const mergeOf = (document: LiveDocument, update: Uint8Array): unknown => refusalOf(proseModel.merge(document, update));

const element = (name: string, attributes: Record<string, string> = {}): Y.XmlElement => {
  const made = new Y.XmlElement(name);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  return made;
};

const textOf = (insert: (text: Y.XmlText) => void): Y.XmlElement => {
  const [made, text] = [element("textblock", { id: "new" }), new Y.XmlText()];
  insert(text);
  made.insert(0, [text]);
  return made;
};

const pushing =
  (make: () => Y.XmlElement | Y.XmlText) =>
  (fragment: Y.XmlFragment): void => {
    fragment.push([make()]);
  };

const nested = (name: string, child: Y.XmlElement | Y.XmlText): Y.XmlElement => {
  const made = element(name, { id: "new" });
  made.insert(0, [child]);
  return made;
};

test.each<[string, (fragment: Y.XmlFragment, yjs: Y.Doc) => void]>([
  ["a block of no known type", pushing(() => element("widget"))],
  ["a table without a row", pushing(() => nested("table", element("cell")))],
  ["a document in a document", pushing(() => element("doc"))],
  ["a text as a block", pushing(() => element("text"))],
  ["the name of an object's own field", pushing(() => element("constructor"))],
  ["letters outside a block", pushing(() => new Y.XmlText("x"))],
  ["a block in a block", pushing(() => nested("textblock", element("textblock")))],
  ["letters in a divider", pushing(() => nested("divider", new Y.XmlText("x")))],
  ["an attribute no block has", pushing(() => element("textblock", { color: "red" }))],
  ["an attribute of another block", pushing(() => element("divider", { level: "1" }))],
  ["an attribute that is not valid", pushing(() => element("textblock", { kind: "table" }))],
  ["a mark of no known type", pushing(() => textOf((text) => { text.insert(0, "x", { blink: {} }); }))],
  ["a link to a script", pushing(() => textOf((text) => { text.insert(0, "x", { link: { href: "javascript:alert(1)" } }); }))],
  ["a link to nowhere", pushing(() => textOf((text) => { text.insert(0, "x", { link: {} }); }))],
  ["an object in a text", pushing(() => textOf((text) => { text.insertEmbed(0, { image: "x" }); }))],
  ["another root", (_, yjs) => { yjs.getMap("other").set("a", 1); }],
])("[PROSE-12] a merge that brings %s is refused, for a document and for none", (_, change) => {
  const refused = { error: "InvalidParams", message: expect.stringContaining("is not one of a document") as unknown };

  expect(mergeOf(writtenAs("words"), doneBy(writtenAs("words"), change))).toStrictEqual(refused);
  expect(mergeOf(kept(), doneBy(kept(), change))).toStrictEqual(refused);
});

test("[LIVE-5] bytes that are no update are refused", () => {
  const bytes = [new Uint8Array(), new Uint8Array([255, 255, 255]), new TextEncoder().encode("a=o"), proseModel.state(writtenAs("words")).slice(0, 30)];

  expect(bytes.map((update) => mergeOf(writtenAs("words"), update))).toStrictEqual(
    bytes.map(() => ({ error: "InvalidParams", message: expect.stringContaining("The update") as unknown })),
  );
});

test("[LIVE-5] an update that builds on one the document does not hold is refused, be it letters or a delete", () => {
  const document = writtenAs("words");
  const ahead = { ...document, parts: [...document.parts] };
  mergedInto(ahead, typedIn(document, [0, (text) => { text.insert(5, " more"); }]));
  const updates = [
    typedIn(ahead, [0, (text) => { text.insert(10, "!"); }]),
    typedIn(ahead, [0, (text) => { text.delete(6, 2); }]),
  ];
  const refused = { error: "InvalidParams", message: "The update builds on one that the document does not hold." };

  expect(updates.map((update) => mergeOf(document, update))).toStrictEqual([refused, refused]);
  expect(updates.map((update) => mergeOf(ahead, update))).toStrictEqual(["done", "done"]);
});

test("[LIVE-6] an update that brings nothing new changes nothing", () => {
  const document = writtenAs("words");
  const update = typedIn(document, [0, (text) => { text.insert(5, "!"); }]);

  expect(mergedInto(document, update)).not.toBeNull();
  expect([update, proseModel.state(document), proseModel.state(kept())].map((again) => worked(proseModel.merge(document, again)))).toStrictEqual([null, null, null]);
});

test("[LIVE-2] [LIVE-7] the state is the whole document, and the update of a change takes a holder to it", () => {
  const document = writtenAs("# Plan\n\n- one");
  const before = proseModel.state(document);
  const made = editedIn(document, { op: "replace", target: { find: "one" }, content: { text: "two" } });
  const [whole, stepped, marked] = [[proseModel.state(document)], [before, changeIn(made).update], [changeIn(made).state]].map((parts) => readText({ session: "s", parts }));

  expect(whole).toContain("- two");
  expect([stepped, marked]).toStrictEqual([whole, whole]);
});

const typing = (document: LiveDocument, words: string): Uint8Array =>
  typedIn(document, [1, (text) => { text.insert(0, words); }]);

const removing = (document: LiveDocument): Uint8Array =>
  doneBy(document, (fragment) => {
    fragment.delete(1, 1);
  });

const asIs = (updates: Uint8Array[]): Uint8Array[] => updates;

const reversed = (updates: Uint8Array[]): Uint8Array[] => updates.toReversed();

test.each([["first", asIs], ["last", reversed]])("[PROSE-13] words typed into a block that another person removes are put back at the end, when they come %s", (_, inOrder) => {
  const document = writtenAs("above\n\ngone\n\nbelow");
  const updates = [typing(document, "kept words "), removing(document)];
  const notices = noticesOf(document, ...inOrder(updates));

  expect(blocksOf(document)).toStrictEqual(["above", "below", "kept words"]);
  expect(notices).toStrictEqual([[], ['Words typed into a block that someone else removed or moved were put back at the end: "kept words"']]);
  expect(new Set(idsOf(document)).size).toBe(3);
});

test("[PROSE-13] an agent that rewords a block leaves what a person types there meanwhile where it is, and removing the block puts it at the end", () => {
  const document = writtenAs("above\n\nwe ship on Friday\n\nbelow");
  const [early, late] = [typing(document, "Yes, "), typedIn(document, [2, (text) => { text.insert(5, " it"); }])];
  const [, id = "", last = ""] = idsOf(document);
  editedIn(document, { op: "replace", target: { blocks: [id] }, content: { markdown: "We **ship** on Monday" }, force: true }, { op: "delete", target: { blocks: [last] }, force: true });
  const notices = noticesOf(document, early, late);

  expect(readText(document)).toContain("Yes, We **ship** on Monday");
  expect(blocksOf(document)).toStrictEqual(["above", "Yes, We ship on Monday", "it"]);
  expect(notices).toStrictEqual([[], [expect.stringContaining("put back at the end") as unknown]]);
});

test("[PROSE-13] letters that whoever sends them removed again, and spaces, are not put back, and what two people lose stays apart", () => {
  const document = writtenAs("above\n\ngone");
  const spaces = typing(document, "   ");
  const unsaid = typedIn(document, [1, (text) => { text.insert(0, "oops"); text.delete(1, 2); }]);
  const again = typing(document, "other");
  mergedInto(document, removing(document));

  expect(noticesOf(document, spaces, unsaid)).toStrictEqual([[], [expect.stringContaining('"os"') as unknown]]);
  expect(blocksOf(document)).toStrictEqual(["above", "os"]);
  mergedInto(document, Y.mergeUpdates([again, unsaid]));
  expect(blocksOf(document)).toStrictEqual(["above", "os", "other"]);
});

test("[PROSE-13] whoever removes a block removes the words they saw in it, and only the others are put back", () => {
  const document = writtenAs("above\n\ngone");
  const early: Uint8Array[] = [];
  const all = doneBy(document, (fragment, yjs) => {
    wordsIn(fragment, 1).insert(0, "se");
    wordsIn(fragment, 0).insert(0, "from ");
    wordsIn(fragment, 1).insert(2, "en, ");
    early.push(Y.encodeStateAsUpdate(yjs));
    wordsIn(fragment, 1).insert(6, "unseen, ");
  });
  noticesOf(document, ...early);
  const removed = removing(document);
  noticesOf(document, all, removed);

  expect(blocksOf(document)).toStrictEqual(["from above", "unseen,"]);
});

test("[PROSE-14] a block without an id gets one, and so does a block with that of an earlier one", () => {
  const document = writtenAs("first");
  const [id = ""] = idsOf(document);
  const change = mergedInto(
    document,
    doneBy(document, (fragment) => {
      fragment.push([element("textblock"), element("divider", { id }), element("divider", { id: "mine" })]);
    }),
  );
  const ids = idsOf(document);

  expect(change?.notices).toStrictEqual(["Blocks without an id of their own got one: 2."]);
  expect([ids[0], ids[3], new Set(ids).size]).toStrictEqual([id, "mine", 4]);
  expect(ids.every((one) => /^[a-z][a-z2-9]{4}$|^mine$/u.test(one))).toBe(true);
});

test("[PROSE-15] an edit keeps the letters that stay, with their style, and merges with what a person types between them", () => {
  const document = writtenAs("We ship **on Friday** for sure");
  const before = letterIds(document, 0);
  const update = typedIn(document, [0, (text) => { text.insert(2, " all"); }]);
  editedIn(document, { op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }, { op: "replace", target: { find: "sure" }, content: { text: "certain" } });
  const after = letterIds(document, 0);
  mergedInto(document, update);

  expect(after.slice(0, 11)).toStrictEqual(before.slice(0, 11));
  expect(after.slice(14, 22)).toStrictEqual(before.slice(14, 22));
  expect(readText(document)).toContain("We all ship **on Monday** for certain");
});

test("[PROSE-15] an edit changes the style and the kind of a block in place", () => {
  const document = writtenAs("plain words\n\nlast");
  const [id = ""] = idsOf(document);
  const before = letterIds(document, 0);
  editedIn(document, { op: "replace", target: { blocks: [id] }, content: { markdown: "## plain **words** [here](https://a.io)" }, force: true });
  const heading = letterIds(document, 0);
  const styled = readText(document);
  editedIn(document, { op: "replace", target: { blocks: [id] }, content: { markdown: "plain words" }, force: true });

  expect(styled).toContain("## plain **words** [here](https://a.io)");
  expect(heading.slice(0, 11)).toStrictEqual(before);
  expect([idsOf(document)[0], letterIds(document, 0), blocksOf(document)]).toStrictEqual([id, before, ["plain words", "last"]]);
  expect(readText(document)).not.toContain("**");
});

test("[PROSE-15] an edit that adds and removes blocks rewords the one between them, and leaves the letters of the rest", () => {
  const document = writtenAs("one\n\ntwo\n\nthree\n\nfour\n\n---");
  const before = [2, 3].map((block) => letterIds(document, block));
  editedIn(
    document,
    { op: "insert", at: { root: true }, side: "start", content: { markdown: "new\n\nnewer" } },
    { op: "delete", target: { find: "one" } },
    { op: "insert", at: { find: "three" }, side: "after", content: { text: " and more" } },
    { op: "insert", at: { root: true }, side: "end", content: { markdown: "last" } },
  );

  expect(blocksOf(document)).toStrictEqual(["new", "newer", "two", "three and more", "four", "---", "last"]);
  expect([letterIds(document, 3).slice(0, 5), letterIds(document, 4)]).toStrictEqual(before);
});

test("[PROSE-15] an edit of a block that Yjs holds in several texts, or in none, finds the right letters", () => {
  const document = writtenAs("first\n\nlast");
  mergedInto(
    document,
    doneBy(document, (fragment) => {
      addTexts(fragment, "second", "third");
      fragment.insert(1, [element("textblock", { id: "bare", kind: "quote" })]);
    }),
  );
  const [id = ""] = idsOf(document);
  editedIn(document, { op: "replace", target: { blocks: [id] }, content: { markdown: "fir**nd**ird" }, force: true }, { op: "replace", target: { blocks: ["bare"] }, content: { text: "new" }, force: true });

  expect(readText(document).replaceAll(/@\w+ \w{8}/gu, "@")).toBe("@\n@\nfir**nd**ird\n@\n> new\n@\nlast");
});

test("[PROSE-15] an edit of words in the last of several texts of a block leaves the others alone", () => {
  const document = writtenAs("first ");
  noticesOf(document, doneBy(document, (fragment) => {
    addTexts(fragment, "second ", "third");
  }));
  editedIn(document, { op: "replace", target: { find: "third" }, content: { text: "bird" } }, { op: "replace", target: { find: "econ" }, content: { markdown: "**all**" } });

  expect(readText(document)).toContain("firsts**all**d bird");
});

test("[PROSE-15] an edit that takes the place of an earlier one is made of the same bytes, whoever asks", () => {
  const asked = [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "a\n\nb" } }];
  const bytes = [kept(), kept(), { ...kept(), session: "other" }].map((document) => changeIn(worked(proseModel.edit(document, { ops: asked, names: NAMES }))).update);
  const clients = bytes.map((update) => [...new Set(Y.decodeUpdate(update).structs.map(({ id }) => id.client))]);

  expect(bytes[1]).toStrictEqual(bytes[0]);
  expect(bytes[2]).not.toStrictEqual(bytes[0]);
  expect(clients.map(({ length }) => length)).toStrictEqual([1, 1, 1]);
  expect(Math.min(...clients.flat())).toBeGreaterThanOrEqual(2 ** 32);
  expect(Math.max(...clients.flat())).toBeLessThan(2 ** 33);
  expect(clients[2]).not.toStrictEqual(clients[0]);
});

test("[PROSE-14] the ids of new blocks differ between one edit and the next", () => {
  const document = writtenAs("a");
  editedIn(document, { op: "insert", at: { root: true }, side: "end", content: { markdown: "b\n\nc" } });

  expect(new Set(idsOf(document)).size).toBe(3);
});

test("[LIVE-9] a restore brings back what a revision held, with its ids, and leaves what stayed to Yjs", () => {
  const document = writtenAs("# Plan\n\nkeep this\n\n- gone");
  const [then, text, letters] = [[...document.parts], readText(document), letterIds(document, 1)];
  const [, , id = ""] = idsOf(document);
  editedIn(document, { op: "delete", target: { blocks: [id] }, force: true }, { op: "insert", at: { find: "keep" }, side: "before", content: { text: "do " } });
  const change = proseModel.restore(document, then);
  save(document, change);

  expect([readText(document), letterIds(document, 1), change?.notices]).toStrictEqual([text, letters, []]);
  expect(proseModel.restore(document, then)).toBeNull();
});

test("[PROSE-10] an edit or a view in no known form is refused by its name, and one that cannot be made with its code", () => {
  const document = writtenAs("words");
  const refused = [
    proseModel.edit(document, { ops: [{ op: "wrap" }], names: NAMES }),
    proseModel.edit(document, { ops: "x", names: NAMES }),
    proseModel.edit(document, { ops: [{ op: "delete", target: { blocks: ["none"] }, force: true }], names: NAMES }),
    proseModel.edit(document, { ops: [{ op: "insert", at: { root: true }, side: "end", content: { text: "x" } }, { op: "delete", target: { root: true } }], names: NAMES }),
    proseModel.read(document, { view: { kind: "since" }, names: NAMES }),
    proseModel.read(document, { view: { kind: "block", id: "none" }, names: NAMES }),
  ];

  expect(refused).toMatchObject([
    { ok: false, refusal: { error: "InvalidParams", message: 'ops.0.op: Expected ("insert" | "replace" | "delete" | "move" | "set" | "format" | "split" | "join")' } },
    { ok: false, refusal: { error: "InvalidParams", message: "ops: Expected Array" } },
    { ok: false, refusal: { error: "Conflict", code: "block_gone", opIndex: 0 } },
    { ok: false, refusal: { error: "InvalidParams", code: "guard_missing", opIndex: 1, current: expect.stringContaining("words") as unknown } },
    { ok: false, refusal: { error: "InvalidParams", message: 'view.revision: Expected "revision"' } },
    { ok: false, refusal: { error: "Conflict", code: "block_gone" } },
  ]);
});
