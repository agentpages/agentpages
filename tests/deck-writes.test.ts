import { expect, test } from "vitest";
import { elementOf, idsOn, newDeck, slideOf, slides, writtenBy } from "./support/deck-tools.ts";
import { PLAN, text } from "./support/deck-words.ts";

test("[DECK-100] an edit of some words writes their document and no other", async () => {
  const deck = await newDeck(PLAN);

  await expect(writtenBy(deck, { op: "replace", target: { find: "six weeks" }, content: text("ten weeks") })).resolves.toStrictEqual(["words/p"]);
});

test("[DECK-100] editing another text leaves the items of a list shown as a paragraph intact", async () => {
  const list = '<ul id="l"><li><b>one</b></li><li>two</li></ul>';
  const deck = await newDeck(`<section id="s1">${list}<p id="p">three</p></section>`);
  await deck.edit({ op: "set", target: { element: "l" }, attrs: { tag: "p" } });
  const written = await writtenBy(deck, { op: "replace", target: { find: "three" }, content: text("four") });
  await deck.edit({ op: "set", target: { element: "l" }, attrs: { tag: "ul" } });

  expect(written).toStrictEqual(["words/p"]);
  await expect(elementOf(deck, "l")).resolves.toBe(list);
});

test("[DECK-100] a slide without notes gets no document for them, and one with notes does", async () => {
  const deck = await newDeck(PLAN);
  const written = await writtenBy(deck, slides('<section id="s2"><p id="n">a</p></section><section id="s3"><p id="m">b</p><aside>c</aside></section>'));

  expect(written.toSorted()).toStrictEqual(["deck/main", "slides/s2", "slides/s3", "words/m", "words/n", "words/s3"]);
});

test("[DECK-105] items that go into another, and a paragraph of notes that becomes two, are written", async () => {
  const deck = await newDeck('<section id="s1"><ul id="l"><li>a</li><li>b</li></ul><aside><p>c<br>d</p></aside></section>');
  await deck.edit({ op: "replace", target: { element: "l" }, content: { html: "<ul><li>a<ul><li>b</li></ul></li></ul>" }, force: true }, { op: "set", target: { slide: "s1" }, attrs: { notes: "<p>c</p><p>d</p>" } });

  await expect(slideOf(deck, "s1")).resolves.toContain("<li>a<ul><li>b</li></ul></li>");
  await expect(slideOf(deck, "s1")).resolves.toContain("<aside><p>c</p><p>d</p></aside>");
});

test("[DECK-100] a chart that an earlier op of the edit made is copied with its rows", async () => {
  const deck = await newDeck(PLAN);
  const chart = '<section id="s2"><chart id="k">{"mark":"bar","x":"year","y":["cost"]}\n\nyear,cost\n2031,10</chart></section>';
  await deck.edit(slides(chart), { op: "copy", target: { element: "k" }, to: { slide: "s1" }, side: "end" });

  await expect(elementOf(deck, String((await idsOn(deck, "s1")).at(-1)))).resolves.toContain("2031,10");
});
