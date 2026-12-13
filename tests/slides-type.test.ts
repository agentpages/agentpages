import { DECK, SLIDE } from "@agentpages/protocol";
import { slidesType } from "@agentpages/slides";
import { expect, test } from "vitest";
import { call, errorOf, HTML, inTurn, PAGE, world } from "./support/store.ts";
import { storeDeck } from "./support/stored-deck.ts";

const NO_ERROR = undefined;

const ACCEPTED = [
  { words: [{ text: "x", bold: true, italic: true, underline: true, strike: true, code: true, script: "sub", href: "https://a.test/", look: { color: "#ff0000" } }] },
  { items: [{ depth: 0, ordered: true, words: [], look: {} }, { depth: 8, ordered: false, words: [] }] },
  { rows: [[{ header: true, colspan: 100, rowspan: 1, classes: ["b"], style: {}, words: [] }]] },
  { csv: "a,b" },
  { svg: "<svg></svg>" },
  { notes: [[{ text: "note" }]] },
];

const REFUSED = [
  {},
  { words: [{ text: 1 }] },
  { words: [{ text: "x", bold: false }] },
  { words: [{ text: "x", script: "up" }] },
  { words: [{ text: "x", other: 1 }] },
  { items: [{ depth: 9, ordered: true, words: [] }] },
  { items: [{ depth: -1, ordered: true, words: [] }] },
  { items: [{ depth: 0.5, ordered: true, words: [] }] },
  { rows: [[{ header: true, colspan: 0, classes: [], style: {}, words: [] }]] },
  { rows: [[{ header: true, rowspan: 101, classes: [], style: {}, words: [] }]] },
  { csv: "a", svg: "b" },
  { notes: [{ text: "no line" }] },
  { notes: [], more: 1 },
];

test("[TYPES-1] [TYPES-9] a Store with the two models takes the type, a deck of it, and the words of its elements", async () => {
  const { target } = await storeDeck({ html: "<section><h1>One</h1></section>" });
  const errorFor = async (data: object, at: number): Promise<string | undefined> =>
    errorOf(await call(target, ["state_commit", { pageId: PAGE, scope: "page", opId: `00000000-0000-4000-8000-0000000009${String(at + 10)}`, ops: [{ op: "put", collection: "words", id: "n1", data }] }]));

  expect(await inTurn([...ACCEPTED.entries()], ([at, data]) => errorFor(data, at))).toStrictEqual(Array.from(ACCEPTED, () => NO_ERROR));
  expect(await inTurn([...REFUSED.entries()], ([at, data]) => errorFor(data, at + 20))).toStrictEqual(REFUSED.map(() => "InvalidParams"));
});

test("[TYPES-1] [PAGES-23] the type has the collections of a deck, and a view that may fill the screen", () => {
  const { typeId, title, description, instructions, collections, exports, content } = slidesType(HTML);

  expect({ typeId, title, exports, content }).toStrictEqual({ typeId: "slides", title: "Slides", exports: {}, content: { html: HTML, permissions: { fullscreen: {} } } });
  expect(Object.keys(collections)).toStrictEqual(["deck", "slides", "words"]);
  expect(collections.words).toMatchObject({ schema: { $schema: "https://json-schema.org/draft/2020-12/schema" } });
  expect([collections.deck, collections.slides]).toStrictEqual([{ live: DECK }, { live: SLIDE }]);
  expect(`${description} ${instructions}`).toMatch(/slides.*`deck`.*`slides`.*`words`/su);
});

test("[LIVE-15] a Store without the models of a deck does not take the type", async () => {
  const published = await call(world(), ["types_publish", { ...slidesType(HTML), opId: "00000000-0000-4000-8000-000000000901", baseVersion: 0 }]);

  expect(errorOf(published)).toBe("InvalidParams");
});
