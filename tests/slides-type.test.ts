import type { StoredWords } from "@agentpages/deck";
import { DECK, DECK_EXPORTS, type Op, SLIDE, WORDS } from "@agentpages/protocol";
import { slidesType } from "@agentpages/slides";
import { expect, test } from "vitest";
import { call, errorOf, HTML, inTurn, PAGE, world } from "./support/store.ts";
import { wordsOf } from "./support/slides.ts";
import { storeDeck } from "./support/stored-deck.ts";

const NO_ERROR = undefined;

const ACCEPTED: StoredWords[] = [{ words: [{ text: "x" }] }, { csv: "a,b" }, { svg: "<svg></svg>" }, { notes: [[{ text: "note" }]] }];

const REFUSED = [{}, { csv: 1 }, { csv: "a", svg: "b" }, { words: [] }];

test("[TYPES-1] [TYPES-9] a Store with the models of a deck takes the type, a deck of it, and what its elements hold", async () => {
  const { target } = await storeDeck({ html: "<section><h1>One</h1></section>" });
  const errorFor = async (written: Op, at: number): Promise<string | undefined> =>
    errorOf(await call(target, ["state_commit", { pageId: PAGE, scope: "page", opId: `00000000-0000-4000-8000-0000000009${String(at + 10)}`, ops: [written] }]));

  expect(await inTurn([...ACCEPTED.entries()], ([at, words]) => errorFor(wordsOf(`e${String(at)}`, words), at))).toStrictEqual(Array.from(ACCEPTED, () => NO_ERROR));
  expect(await inTurn([...REFUSED.entries()], ([at, data]) => errorFor({ op: "put", collection: "data", id: "e1", data }, at + 20))).toStrictEqual(REFUSED.map(() => "InvalidParams"));
});

test("[TYPES-1] [PAGES-23] [DECK-108] the type has the collections of a deck, the PowerPoint file its view makes, and a view that may fill the screen", () => {
  const { typeId, title, description, collections, exports, content } = slidesType(HTML);

  expect({ typeId, title, exports, content }).toStrictEqual({ typeId: "slides", title: "Slides", exports: DECK_EXPORTS, content: { html: HTML, permissions: { fullscreen: {} } } });
  expect(Object.keys(collections)).toStrictEqual(["deck", "slides", "words", "data"]);
  expect([collections.deck, collections.slides, collections.words]).toStrictEqual([{ live: DECK }, { live: SLIDE }, { live: WORDS }]);
  expect(description).toContain("slides");
});

test("[LIVE-15] a Store without the models of a deck does not take the type", async () => {
  const published = await call(world(), ["types_publish", { ...slidesType(HTML), opId: "00000000-0000-4000-8000-000000000901", baseVersion: 0 }]);

  expect(errorOf(published)).toBe("InvalidParams");
});
