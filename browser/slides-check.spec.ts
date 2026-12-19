import { expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { agentAt } from "../tests/support/agent.ts";
import { caseDecks, deckOf, saidOf } from "../tests/support/layout-cases.ts";
import { inTurn } from "../tests/support/turns.ts";
import { publishDeck } from "./support/deck.ts";
import { photographerOn, sizeOf } from "./support/render.ts";
import { test } from "./support/test.ts";

const MANY = 2 * 60_000;

for (const { about, cases } of caseDecks) {
  test(`[DECK-82] [DECK-83] [DECK-84] [DECK-85] [DECK-86] [DECK-87] [DECK-98] [DECK-107] in renders of slides ${about}`, async ({ command }) => {
    test.setTimeout(MANY);
    const { pageId } = await publishDeck(command, { html: deckOf(cases) });
    const { render } = await photographerOn(command);
    const found = await inTurn(cases.map((_, at) => `s${at + 1}`), async (part) => (await render(pageId, { part })).result?.diagnostics.map(({ kind }) => kind));

    expect(cases.map(({ name }, at) => [name, found[at]])).toEqual(cases.map(({ name, finds }) => [name, finds]));
  });
}

test("[RENDER-33] a render says of each finding which element it is, where it is and how much is wrong", async ({ command }) => {
  test.setTimeout(MANY);
  const { pageId } = await publishDeck(command, { html: deckOf(saidOf) });
  const { render } = await photographerOn(command);
  const found = await inTurn(saidOf.map((_, at) => `s${at + 1}`), async (part) => (await render(pageId, { part })).result?.diagnostics);

  expect(found).toMatchObject(saidOf.map(({ finding: { elements: [{ box } = { box: {} }], ...finding } }) => [{ ...finding, elements: [{ box }] }]));
});

const DRAWING = `<section><svg viewBox="0 0 100 100" style="position:absolute;left:100px;top:100px;width:400px;height:400px">
  <text x="5" y="30" font-size="10">Large</text><text x="5" y="60" font-size="5">Small</text></svg></section>`;

test("[DECK-86] words in a drawing are as large as the drawing shows them", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: DRAWING });
  const { result } = await (await photographerOn(command)).render(pageId, { part: "s1" });

  expect(result?.diagnostics).toEqual([expect.objectContaining({ kind: "small_text", size: 20 })]);
});

/** A row with no gap, of a figure over each caption. */
const rowOf = (...all: [figure: string, caption: string][]): string =>
  `<section style="padding:110px 120px;display:flex;flex-direction:column;font-family:'Courier New',monospace"><div style="display:flex;justify-content:space-between;align-items:center;flex:1">${all.map(([figure, caption]) => `<div><p style="font-size:180px;line-height:1.1">${figure}</p><p style="font-size:24px">${caption}</p></div>`).join("")}</div></section>`;

const ROWS = [
  rowOf(["1,286", "thousand euros in the quarter, against a plan of 1,200"], ["+27%", "on last year"], ["467", "thousand euros in September, our best month"]),
  rowOf(["212", "new shops this quarter, more than ever before"], ["1,460", "shops in all"], ["31", "shops left, most of them for long delivery times"]),
];

test("[DECK-98] figures in a row without a gap that read as one are found", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: ROWS.join("") });
  const { render } = await photographerOn(command);
  const found = await inTurn(["s1", "s2"], async (part) => (await render(pageId, { part })).result?.diagnostics);

  expect(found).toEqual(ROWS.map(() => [expect.objectContaining({ kind: "touching", gap: expect.any(Number) })]));
});

const CARD = "A card that holds far too many words for its fixed height. ";
const LONG = "A long paragraph that pushes the slide past its bottom edge. ";

const PLANTED = `
<section style="padding:128px;display:flex;flex-direction:column;gap:40px;font-size:32px;line-height:1.4">
  <h2 style="font-size:72px">Results by team</h2>
  <div style="display:flex;gap:32px">
    <p style="flex:1;height:120px;background:#eeeeee">${CARD.repeat(6)}</p>
    <p style="flex:1;background:#eeeeee">Short card</p>
  </div>
  <p>${LONG.repeat(40)}</p>
  <p style="position:absolute;left:1700px;top:900px;width:400px;background:#ffcc00">Badge off the right edge</p>
  <p style="position:absolute;left:160px;top:150px;width:300px;font-size:14px;background:#00ccff">Tiny text over the title</p>
</section>`;

test("[RENDER-30] [RENDER-33] the faults planted in one slide are all found, and the slide is still stored and shown", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: PLANTED });
  const { result, png } = await (await photographerOn(command)).render(pageId, { part: "s1", viewport: { width: 960, height: 540 } });

  expect(sizeOf(png)).toEqual([960, 540]);
  expect(result?.diagnostics).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: "off_canvas", past: { bottom: expect.any(Number) } }),
    expect.objectContaining({ kind: "off_canvas", past: { right: expect.any(Number) } }),
    expect.objectContaining({ kind: "overflow" }),
    expect.objectContaining({ kind: "small_text", size: 14 }),
    expect.objectContaining({ kind: "overlap", elements: [expect.objectContaining({ box: expect.objectContaining({ y: 128 }) }), expect.objectContaining({ box: expect.objectContaining({ y: 150 }) })] }),
  ]));
});

const FAULTY = `<section id="s1"><h1 id="title" style="position:absolute;left:160px;top:120px;width:1600px;height:100px;font-size:72px">Results by team</h1>
<p id="note" style="position:absolute;left:160px;top:400px;width:600px;height:60px;font-size:18px">Too small to read</p></section>
<section id="s2" style="padding:80px"><h1 id="next">Next</h1><p id="badge" style="position:absolute;left:1700px;top:900px;width:400px;height:60px;font-size:40px;background-color:#ffcc00">Badge past the edge</p></section>`;

test("[DECK-81] [DECK-88] an agent reads in the answer to its edit what looks wrong on the slides, and nothing once it is mended", async ({ command }) => {
  const agent = await agentAt(command);
  const pageId = randomUUID();
  const said = async (name: string, input: Record<string, unknown>): Promise<unknown> => (await agent.callTool({ name, arguments: { pageId, opId: randomUUID(), ...input } })).structuredContent;
  await said("pages_publish", { baseVersion: 0, title: "Deck", content: { kind: "type", typeId: "slides" } });
  const faulty = await said("deck_edit", { ops: [{ op: "insert", at: { deck: true }, side: "end", content: { html: FAULTY } }] });
  const mended = await said("deck_edit", { ops: [{ op: "set", target: { element: "note" }, style: { "font-size": "28px" } }, { op: "set", target: { element: "badge" }, style: { left: "1400px" } }] });

  expect(faulty).toMatchObject({
    layout: [
      "Checked at seq 1.",
      "s1: note (600x60 at 160,400) small_text: 18 px is too small to read from afar. Use 24 px or more.",
      "s2: badge (400x60 at 1700,900) off_canvas: 180 px past the right edge of the slide. Move it in, or make it smaller.",
    ].join("\n"),
  });
  expect(mended).toMatchObject({ seq: 2 });
  expect(mended).not.toHaveProperty("layout");
});

test("[RENDER-31] [DECK-25] a slide that is not there is refused, and one that is there has a picture", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: "<section><h1>One</h1></section><section style=\"padding:80px\"><h1>Two</h1></section>" });
  const { render } = await photographerOn(command);

  expect((await render(pageId, { part: "s9" })).error).toBe("NotFound");
  expect((await render(pageId, { part: "s2" })).result).toMatchObject({ settled: true, diagnostics: [] });
});
