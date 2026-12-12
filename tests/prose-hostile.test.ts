import { FRAGMENT, proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, doneBy, editedIn, type Kept, kept, mergedInto, readText, refusalOf, wordsIn, writtenAs } from "./support/prose-live.ts";

const LONG = 200_000;

const longBlock = (fragment: Y.XmlFragment): void => {
  const block = new Y.XmlElement("textblock");
  block.setAttribute("id", "long1");
  block.insert(0, [new Y.XmlText(`${"x".repeat(LONG)} end`)]);
  fragment.push([block]);
};

test("[PROSE-13] letters by the hundred thousand that a person removes, or a block of them, merge", () => {
  const [byLetters, byBlock] = [kept(), kept()];
  for (const document of [byLetters, byBlock]) mergedInto(document, doneBy(document, longBlock));
  mergedInto(byLetters, doneBy(byLetters, (fragment) => { wordsIn(fragment, 0).delete(0, LONG); }));
  mergedInto(byBlock, doneBy(byBlock, (fragment) => { fragment.delete(0, 1); }));

  expect([blocksOf(byLetters), readText(byBlock)]).toStrictEqual([["end"], expect.stringContaining("no text yet")]);
});

const deepBlock = (depth: number) => (fragment: Y.XmlFragment): void => {
  const block = new Y.XmlElement("textblock");
  block.setAttribute("id", "deep1");
  Reflect.apply(block.setAttribute.bind(block), undefined, ["depth", depth]);
  block.insert(0, [new Y.XmlText("deep")]);
  fragment.push([block]);
};

test("[PROSE-12] a block deeper than 23 is refused, and an agent's lists nest no deeper", () => {
  const document = kept();
  const refused = [24, 999_999, 1.5, -1].map((depth) => proseModel.merge(document, doneBy(document, deepBlock(depth))).ok);
  mergedInto(document, doneBy(document, deepBlock(23)));
  const nested = Array.from({ length: 30 }, (_, depth) => `${"  ".repeat(depth)}- item ${String(depth)}`).join("\n");
  editedIn(document, { op: "insert", at: { root: true }, side: "end", content: { markdown: nested } });
  const depths = readText(document, "outline").split("\n").slice(1).map((line) => /^@\w+ \w+ ( *)/u.exec(line)?.[1]?.length);

  expect(refused).toStrictEqual([false, false, false, false]);
  expect(Math.max(...depths.map(Number))).toBe(46);
});

const varUint = (number: number): number[] => (number < 0x80 ? [number] : [0x80 | number % 0x80, ...varUint(Math.floor(number / 0x80))]);

const varString = (text: string): number[] => [...varUint(text.length), ...new TextEncoder().encode(text)];

/** An update of one struct, as Yjs writes it, with the deletes after it. */
const structUpdate = ({ client, clock, struct, deletes = [0] }: { client: number; clock: number; struct: number[]; deletes?: number[] }): Uint8Array =>
  Uint8Array.from([1, 1, ...varUint(client), ...varUint(clock), ...struct, ...deletes]);

const GC = (length: number): number[] => [0, ...varUint(length)];

/** The info of a struct that names the struct on its left, and the content that comes after that. */
const after = ({ client, clock }: Y.ID, [content, ...bytes]: number[]): number[] => [0x80 | (content ?? 0), ...varUint(client), ...varUint(clock), ...bytes];

const storeOf = (document: Kept): number => Math.max(...docFrom(proseModel.state(document)).store.clients.keys());

const lastLetter = (document: Kept): Y.ID => {
  const text = wordsIn(docFrom(proseModel.state(document)).getXmlFragment(FRAGMENT), 0);
  const item = Y.createRelativePositionFromTypeIndex(text, text.length - 1).item;
  if (item === null) throw new Error("The block has no letters.");
  return item;
};

/** What a document reads as, and what its state reads as when it is all a document holds. */
const readings = (document: Kept): string[] => [readText(document), readText({ session: document.session, parts: [proseModel.state(document)] })];

/** Whether an agent and a person can still write, and what they wrote is read from the log and from the state alike. */
const stillWorks = (document: Kept): boolean => {
  editedIn(document, { op: "insert", at: { root: true }, side: "end", content: { markdown: "by an agent" } });
  mergedInto(document, doneBy(document, (fragment) => { wordsIn(fragment, 0).insert(0, "By a person: "); }));
  const [log = "", state] = readings(document);
  return log === state && log.includes("By a person: words") && log.includes("by an agent");
};

test("[PROSE-23] an update that writes as the Store, or at a clock that no editor reaches, is refused, and the document stays as it was", () => {
  const document = writtenAs("words");
  const store = storeOf(document);
  const clock = Y.getState(docFrom(proseModel.state(document)).store, store);
  const asStore = docFrom(proseModel.state(document));
  asStore.clientID = store;
  wordsIn(asStore.getXmlFragment(FRAGMENT), 0).insert(0, "forged ");
  const hostile = [
    structUpdate({ client: store, clock, struct: GC(Number.MAX_SAFE_INTEGER - clock - 5) }),
    structUpdate({ client: 77, clock: 0, struct: GC(2 ** 32 + 1) }),
    structUpdate({ client: 77, clock: 2 ** 32, struct: GC(1) }),
    Uint8Array.from([0, 1, ...varUint(77), 1, 0, ...varUint(2 ** 40)]),
    Y.encodeStateAsUpdate(asStore, Y.encodeStateVector(docFrom(proseModel.state(document)))),
  ];
  const before = readings(document);

  expect(hostile.map((update) => proseModel.merge(document, update).ok)).toStrictEqual([false, false, false, false, false]);
  expect(readings(document)).toStrictEqual(before);
  expect(stillWorks(document)).toBe(true);
});

test("[PROSE-12] a merge that brings bytes, JSON or a value among letters, attributes of a text or of the fragment, is refused", () => {
  const document = writtenAs("words");
  const letter = lastLetter(document);
  const hostile = [
    structUpdate({ client: 77, clock: 0, struct: after(letter, [3, 2, 1, 2]) }),
    structUpdate({ client: 77, clock: 0, struct: after(letter, [2, 1, ...varString("1")]) }),
    structUpdate({ client: 77, clock: 0, struct: after(letter, [8, 1, 120]) }),
    structUpdate({ client: 77, clock: 0, struct: [0x20 | 8, 1, ...varString(FRAGMENT), ...varString("hidden"), 1, 120] }),
    doneBy(document, (fragment) => { wordsIn(fragment, 0).setAttribute("color", "red"); }),
  ];
  const refusals = hostile.map((update) => refusalOf(proseModel.merge(document, update)));

  expect(refusals).toStrictEqual(Array.from({ length: 5 }, () => ({ error: "InvalidParams", message: expect.stringContaining("is not one of a document") as unknown })));
  expect(stillWorks(document)).toBe(true);
});

test("[PROSE-10] a find or a search without a letter is refused", () => {
  const empty = [{ op: "delete", target: { find: "" } }, { op: "delete", target: { find: "  \n" } }].map((op) => refusalOf(proseModel.edit(kept(), [op])));
  const searches = ["", " "].map((text) => refusalOf(proseModel.read(kept(), { kind: "search", text })));

  expect([...empty, ...searches]).toStrictEqual(Array.from({ length: 4 }, () => expect.objectContaining({ error: "InvalidParams" }) as unknown));
});

const letterAt = (document: Kept, at: number): Y.ID => {
  const text = wordsIn(docFrom(proseModel.state(document)).getXmlFragment(FRAGMENT), 0);
  return Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0);
};

test("[PROSE-12] letters that say they were made right of one letter and left of an earlier one are refused, and the log and the state agree", () => {
  const document = writtenAs("words");
  const [origin, right] = [letterAt(document, 3), letterAt(document, 1)];
  const reversed = structUpdate({ client: 77, clock: 0, struct: [0xc0 | 4, ...varUint(origin.client), ...varUint(origin.clock), ...varUint(right.client), ...varUint(right.clock), ...varString("abc")] });

  expect(refusalOf(proseModel.merge(document, reversed))).toStrictEqual({ error: "InvalidParams", message: expect.stringContaining("where they say they were not") as unknown });
  expect(stillWorks(document)).toBe(true);
});
