import type { LiveDocument } from "@agentpages/protocol";
import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, changeIn, doneBy, editedIn, idsOf, kept, letterIds, markerOf, mergedInto, noticesOf, readText, refusalOf, removeBlock, save, typedIn, worked, writtenAs, MAX_UPDATE_BYTES } from "./support/prose-live.ts";

const mergeOf = (document: LiveDocument, update: Uint8Array): unknown => refusalOf(proseModel.merge(document, update));

const pushing =
  (attributes: Record<string, unknown>) =>
  (text: Y.Text): void => {
    text.insertEmbed(text.length, markerOf({ id: "new", ...attributes }));
  };

const typing =
  (insert: (text: Y.Text, at: number) => void) =>
  (text: Y.Text): void => {
    pushing({ type: "textblock" })(text);
    insert(text, text.length);
  };

test.each<[string, (text: Y.Text, yjs: Y.Doc) => void]>([
  ["a block of no known type", pushing({ type: "image" })],
  ["a document in a document", pushing({ type: "doc" })],
  ["a text as a block", pushing({ type: "text" })],
  ["the name of an object's own field", pushing({ type: "constructor" })],
  ["a block that does not say what it is", pushing({})],
  ["a text among letters", (text) => { text.insertEmbed(text.length, new Y.Text("x")); }],
  ["a map in a block", (text) => { text.insertEmbed(text.length, markerOf({ type: "textblock", id: "new", more: new Y.Map() })); }],
  ["an attribute no block has", pushing({ type: "textblock", color: "red" })],
  ["an attribute of another block", pushing({ type: "divider", level: 1 })],
  ["an attribute that is not valid", pushing({ type: "textblock", kind: "table" })],
  ["a mark of no known type", typing((text, at) => { text.insert(at, "x", { blink: {} }); })],
  ["a link to a script", typing((text, at) => { text.insert(at, "x", { link: { href: "javascript:alert(1)" } }); })],
  ["a link to nowhere", typing((text, at) => { text.insert(at, "x", { link: {} }); })],
  ["an object in a text", typing((text, at) => { text.insertEmbed(at, { image: "x" }); })],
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
  const [whole, stepped] = [[proseModel.state(document)], [before, changeIn(made).update]].map((parts) => readText({ session: "s", parts }));

  expect(whole).toContain("- two");
  expect(stepped).toStrictEqual(whole);
});

const typingIn = (document: LiveDocument, [block, words]: [number, string]): Uint8Array => typedIn(document, [block, (text) => { text.insert(0, words); }]);

const removing = (document: LiveDocument, block: number): Uint8Array =>
  doneBy(document, (text) => {
    removeBlock(text, block);
  });

const asIs = (updates: Uint8Array[]): Uint8Array[] => updates;

const reversed = (updates: Uint8Array[]): Uint8Array[] => updates.toReversed();

test.each([["first", asIs], ["last", reversed]])("[LIVE-3] words typed into a block that another person removes stay at the start of the block after, when they come %s", (_, inOrder) => {
  const document = writtenAs("above\n\ngone\n\nbelow");
  const notices = noticesOf(document, ...inOrder([typingIn(document, [1, "kept words "]), removing(document, 1)]));

  expect(blocksOf(document)).toStrictEqual(["above", "kept words below"]);
  expect(notices).toStrictEqual([[], []]);
});

test.each([["first", asIs], ["last", reversed]])("[PROSE-13] words that no block of text ends, before a divider or at the end, get a paragraph with a notice, when they come %s", (_, inOrder) => {
  const document = writtenAs("gone\n\n---\n\nalso gone");
  const updates = [typingIn(document, [0, "first "]), typingIn(document, [2, "second "]), doneBy(document, (text) => { removeBlock(text, 2); removeBlock(text, 0); })];
  const notices = noticesOf(document, ...inOrder(updates)).flat();
  const said = ['Words that no block of text held were given a paragraph: "first"', 'Words that no block of text held were given a paragraph: "second"'];

  expect(blocksOf(document)).toStrictEqual(["first", "---", "second"]);
  expect(notices.toSorted((one = "", other = "") => one.localeCompare(other))).toStrictEqual(said);
  expect(new Set(idsOf(document)).size).toBe(3);
});

test("[PROSE-15] an agent that rewords a block leaves what a person types there meanwhile where it is, and removing a block leaves it at the start of the one after", () => {
  const document = writtenAs("above\n\nwe ship on Friday\n\nbelow\n\nend");
  const [early, late] = [typingIn(document, [1, "Yes, "]), typingIn(document, [2, "and "])];
  const [, id = "", last = ""] = idsOf(document);
  editedIn(document, { op: "replace", target: { blocks: [id] }, content: { markdown: "We **ship** on Monday" }, force: true }, { op: "delete", target: { blocks: [last] }, force: true });
  const notices = noticesOf(document, early, late);

  expect(blocksOf(document)).toStrictEqual(["above", "Yes, We ship on Monday", "and end"]);
  expect(notices).toStrictEqual([[], []]);
});

const asClient = (client: number, act: (text: Y.Text) => void) => (text: Y.Text, yjs: Y.Doc): void => {
  yjs.clientID = client;
  act(text);
};

test.each([[1, 2], [2, 1]])("[PROSE-19] what a person types at the end of the last block stays in it while an agent adds a block after it, for clients %i and %i", (person, agent) => {
  const document = writtenAs("first\n\nlast");
  const typed = doneBy(document, asClient(person, (text) => { text.insert(text.length - 1, " words"); }));
  const added = doneBy(document, asClient(agent, (text) => {
    text.insert(text.length, "added");
    text.insertEmbed(text.length, markerOf({ type: "textblock", id: "added" }));
  }));
  noticesOf(document, typed, added);

  expect(blocksOf(document)).toStrictEqual(["first", "last words", "added"]);
});

test.each([[1, 2], [2, 1]])("[PROSE-19] two people who press Enter at the end of one block at once, as another types there, lose and double nothing, for clients %i and %i", (one, other) => {
  const document = writtenAs("first");
  const enter = (client: number): Uint8Array => doneBy(document, asClient(client, (text) => { text.insertEmbed(text.length, markerOf({ type: "textblock", id: `new${String(client)}` })); }));
  const typed = doneBy(document, asClient(3, (text) => { text.insert(text.length - 1, " words"); }));
  noticesOf(document, enter(one), typed, enter(other));

  expect(blocksOf(document)).toStrictEqual(["first words", "", ""]);
});

test("[LIVE-3] whoever removes a block removes the words they saw in it, and the others stay", () => {
  const document = writtenAs("above\n\ngone");
  const early: Uint8Array[] = [];
  const all = doneBy(document, (text, yjs) => {
    text.insert(6, "se");
    text.insert(0, "from ");
    text.insert(13, "en, ");
    early.push(Y.encodeStateAsUpdate(yjs));
    text.insert(17, "unseen, ");
  });
  noticesOf(document, ...early);
  const removed = removing(document, 1);
  noticesOf(document, all, removed);

  expect(blocksOf(document)).toStrictEqual(["from above", "unseen,"]);
});

test("[PROSE-14] a block without an id gets one, and so does a block with that of an earlier one", () => {
  const document = writtenAs("first");
  const [id = ""] = idsOf(document);
  const change = mergedInto(
    document,
    doneBy(document, (text) => {
      for (const marker of [markerOf({ type: "textblock" }), markerOf({ type: "divider", id }), markerOf({ type: "divider", id: "mine" })]) text.insertEmbed(text.length, marker);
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
    { op: "delete", target: { find: "one" }, force: true },
    { op: "insert", at: { find: "three" }, side: "after", content: { text: " and more" } },
    { op: "insert", at: { root: true }, side: "end", content: { markdown: "last" } },
  );

  expect(blocksOf(document)).toStrictEqual(["new", "newer", "two", "three and more", "four", "---", "last"]);
  expect([letterIds(document, 3).slice(0, 5), letterIds(document, 4)]).toStrictEqual(before);
});

test("[PROSE-15] an edit that takes the place of an earlier one is made of the same bytes, whoever asks", () => {
  const asked = [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "a\n\nb" } }];
  const bytes = [kept(), kept(), { ...kept(), session: "other" }].map((document) => changeIn(worked(proseModel.edit(document, { edit: asked, maxUpdateBytes: MAX_UPDATE_BYTES }))).update);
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
    proseModel.edit(document, { edit: [{ op: "wrap" }], maxUpdateBytes: MAX_UPDATE_BYTES }),
    proseModel.edit(document, { edit: "x", maxUpdateBytes: MAX_UPDATE_BYTES }),
    proseModel.edit(document, { edit: [{ op: "delete", target: { blocks: ["none"] }, force: true }], maxUpdateBytes: MAX_UPDATE_BYTES }),
    proseModel.edit(document, { edit: [{ op: "insert", at: { root: true }, side: "end", content: { text: "x" } }, { op: "delete", target: { root: true } }], maxUpdateBytes: MAX_UPDATE_BYTES }),
    proseModel.read(document, { kind: "since" }),
    proseModel.read(document, { kind: "block", id: "none" }),
  ];

  expect(refused).toMatchObject([
    { ok: false, refusal: { error: "InvalidParams", message: '0.op: Expected ("insert" | "split" | "join" | "move" | "replace" | "delete" | "set" | "format")' } },
    { ok: false, refusal: { error: "InvalidParams", message: "Expected Array" } },
    { ok: false, refusal: { error: "Conflict", code: "block_gone", opIndex: 0 } },
    { ok: false, refusal: { error: "InvalidParams", code: "guard_missing", opIndex: 1, current: expect.stringContaining("words") as unknown } },
    { ok: false, refusal: { error: "InvalidParams", message: 'kind: Expected ("outline" | "document" | "block" | "search")' } },
    { ok: false, refusal: { error: "Conflict", code: "block_gone" } },
  ]);
});
