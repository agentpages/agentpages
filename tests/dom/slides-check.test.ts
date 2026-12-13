import type { LayoutFinding, PartReport } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { caseDecks, deckOf, saidOf } from "../support/layout-cases.ts";
import { paint } from "../support/painted.ts";
import { inside, type ViewedDeck, viewDeck } from "../support/slides-view.ts";
import { inTurn } from "../support/store.ts";

const FILES = [{ id: "dusk", mimeType: "image/png", text: "a dusk" }];

/** A deck whose slides can be looked at. */
const checked = async (html: string, said: Partial<Parameters<typeof viewDeck>[0]> = {}): Promise<ViewedDeck> => {
  const deck = await viewDeck({ html, files: FILES, ...said });
  paint();
  return deck;
};

const reportsOn = async (deck: ViewedDeck, part = "s1"): Promise<PartReport[]> => (await deck.inspect([part]))?.reports ?? [];

const findingsOn = async (deck: ViewedDeck, part?: string): Promise<LayoutFinding[]> => (await reportsOn(deck, part)).flatMap(({ findings }) => findings);

test.each(caseDecks)("[DECK-82] [DECK-83] [DECK-84] [DECK-85] [DECK-86] [DECK-87] [DECK-98] $about", async ({ cases }) => {
  const deck = await checked(deckOf(cases));
  const found = await inTurn(cases.map((_, at) => `s${at + 1}`), (part) => findingsOn(deck, part));

  expect(cases.map(({ name }, at) => [name, found[at]?.map(({ kind }) => kind)])).toStrictEqual(cases.map(({ name, finds }) => [name, finds]));
});

test.each(saidOf)("[RENDER-28] a finding names the element, where it is and how much is wrong: $finding.kind", async ({ html, finding }) => {
  expect(await findingsOn(await checked(`<section>${html}</section>`))).toStrictEqual([finding]);
});

const TWO = "<section><p>One</p></section><section><p>Two</p></section>";

test("[VIEW-11] a view reports on the parts that are there in the order asked for, and shows the last of them alone", async () => {
  const deck = await checked(TWO);
  const hidden = inside(deck.element, ".inspected").hidden;
  const inspection = await deck.inspect(["s2", "gone", "s1"]);
  const shown = inside(deck.element, ".inspected");

  expect(inspection).toMatchObject({ parts: ["s1", "s2"], reports: [{ part: "s2" }, { part: "s1" }] });
  expect([hidden, shown.hidden, shown.children.length]).toStrictEqual([true, false, 1]);
  expect(shown.querySelector(".slide")?.shadowRoot?.textContent).toContain("One");
});

test("[VIEW-11] a view names the first 100 parts of many", async () => {
  const deck = await checked("<section></section>", { outline: Array.from({ length: 101 }, (_, at) => ({ id: `s${at + 1}`, kind: "slide" })) });
  const inspection = await deck.inspect([]);

  expect([inspection?.parts.length, inspection?.parts.at(-1), inspection?.reports]).toStrictEqual([100, "s100", []]);
});

test("[VIEW-11] a view that cannot show a deck has no parts", async () => {
  const deck = await viewDeck({ html: TWO, lacks: "state" });

  expect(await deck.inspect(["s1"])).toStrictEqual({ seq: 0, parts: [], reports: [] });
});

test("[VIEW-11] a view looks at a slide as it is now", async () => {
  const deck = await checked(`<section><div style="position:absolute;left:1500px;top:0;width:100px;height:100px;background-color:#eeeeee"></div></section>`);
  const before = await findingsOn(deck);
  await deck.edit({ op: "set", root: "deck", set: { size: "4:3" } });

  expect([before, await findingsOn(deck)].map((found) => found.map(({ kind }) => kind))).toStrictEqual([[], ["off_canvas"]]);
});

test("[VIEW-11] a view looks at every slide as the commit left it that it names, whatever changes while it looks", async () => {
  const deck = await checked(`<section><img src="file:dusk" alt=""></section><section><p style="position:absolute;left:1900px;top:0px;width:400px;height:60px;font-size:40px">Words</p></section>`, { leaves: ["agentpages/files/get"] });
  const before = await deck.inspect([]);
  const looking = deck.inspect(["s1", "s2"]);
  await deck.pass();
  await deck.edit({ op: "set", root: "deck", set: { size: "4:3" } });
  await deck.commit({ op: "delete", collection: "slides", id: "s2" });
  await deck.pass();
  deck.answer();
  const inspection = await looking;

  expect(inspection).toMatchObject({ seq: before?.seq, reports: [{ part: "s1" }, { part: "s2", findings: [{ kind: "off_canvas" }] }] });
  expect((await deck.inspect(["s2"]))?.seq).toBe(Number(before?.seq) + 2);
});

test.each([20, 21])("[RENDER-28] of %i findings on a slide at most 20 are reported, and the report says whether there were more", async (count) => {
  const deck = await checked(`<section>${`<p style="position:absolute;left:0px;top:2000px;width:100px;height:40px">&nbsp;</p>`.repeat(count)}</section>`);

  expect((await reportsOn(deck)).map(({ findings, truncated }) => [findings.length, truncated])).toStrictEqual([[20, count > 20]]);
});
