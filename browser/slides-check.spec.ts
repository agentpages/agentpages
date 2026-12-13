import { expect } from "@playwright/test";
import { caseDecks, deckOf, saidOf } from "../tests/support/layout-cases.ts";
import { inTurn } from "../tests/support/store.ts";
import { publishDeck } from "./support/deck.ts";
import { photographerOn, sizeOf } from "./support/render.ts";
import { test } from "./support/test.ts";

const MANY = 2 * 60_000;

for (const { about, cases } of caseDecks) {
  test(`[DECK-32] [DECK-33] [DECK-34] [DECK-35] [DECK-36] [DECK-37] in renders of slides ${about}`, async ({ command }) => {
    test.setTimeout(MANY);
    const { pageId } = await publishDeck(command, { html: deckOf(cases) });
    const { render } = await photographerOn(command);
    const found = await inTurn(cases.map((_, at) => `s${at + 1}`), async (part) => (await render(pageId, { part })).result?.diagnostics.map(({ kind }) => kind));

    expect(cases.map(({ name }, at) => [name, found[at]])).toEqual(cases.map(({ name, finds }) => [name, finds]));
  });
}

test("[RENDER-28] a render says of each finding which element it is, where it is and how much is wrong", async ({ command }) => {
  test.setTimeout(MANY);
  const { pageId } = await publishDeck(command, { html: deckOf(saidOf) });
  const { render } = await photographerOn(command);
  const found = await inTurn(saidOf.map((_, at) => `s${at + 1}`), async (part) => (await render(pageId, { part })).result?.diagnostics);

  expect(found).toMatchObject(saidOf.map(({ finding: { elements: [{ box } = { box: {} }], ...finding } }) => [{ ...finding, elements: [{ box }] }]));
});

const DRAWING = `<section><svg viewBox="0 0 100 100" style="position:absolute;left:100px;top:100px;width:400px;height:400px">
  <text x="5" y="30" font-size="10">Large</text><text x="5" y="60" font-size="5">Small</text></svg></section>`;

test("[DECK-36] words in a drawing are as large as the drawing shows them", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: DRAWING });
  const { result } = await (await photographerOn(command)).render(pageId, { part: "s1" });

  expect(result?.diagnostics).toEqual([expect.objectContaining({ kind: "small_text", size: 20 })]);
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

test("[RENDER-25] [RENDER-28] the faults planted in one slide are all found, and the slide is still stored and shown", async ({ command }) => {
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

test("[RENDER-26] [DECK-25] a slide that is not there is refused, and one that is there has a picture", async ({ command }) => {
  const { pageId } = await publishDeck(command, { html: "<section><h1>One</h1></section><section><h1>Two</h1></section>" });
  const { render } = await photographerOn(command);

  expect((await render(pageId, { part: "s9" })).error).toBe("NotFound");
  expect((await render(pageId, { part: "s2" })).result).toMatchObject({ settled: true, diagnostics: [] });
});
