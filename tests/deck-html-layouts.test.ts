import type { DeckEditResult, Failure } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { personShares } from "./support/deck-person.ts";
import { type AgentDeck, newDeck, slideOf } from "./support/deck-tools.ts";
import { op, PAGE } from "./support/store.ts";

const CARD = '<section style="padding:10px"><p id="pic">x</p><h1 id="t" class="big" style="color:#ff0000">x</h1><p id="cap">c</p></section>';

const PICTURE = '<img src="file:quay" alt="q">';

interface Filling {
  layout: string;
  words: Record<string, string>;
  notes?: string;
  /** Whether a person merges the layout as it is, which the agent would have had read as a slide. */
  isMerged?: boolean;
}

const deckWith = async ({ layout, isMerged = false }: Filling): Promise<AgentDeck> => {
  const deck = await newDeck('<section id="s0"></section>');
  await called(deck.server, ["files_put", { opId: op(5), pageId: PAGE, id: "quay", name: "quay", mimeType: "image/png", blob: "iVBORw0KGgo=" }]);
  const styles = { big: { "font-size": "50px" }, round: { "border-top-left-radius": "4px" } };
  if (isMerged) await personShares(deck, { ops: [{ op: "set", root: "layouts", set: { l: layout } }], opId: op(7) });
  await deck.edit({ op: "set", target: { theme: true }, attrs: isMerged ? { styles } : { styles, layouts: { l: layout } } });
  return deck;
};

const insert = ({ words, notes }: Filling): Parameters<AgentDeck["edit"]>[0] => ({ op: "insert", at: { deck: true }, side: "end", content: { slides: [{ layout: "l", id: "z", words, ...(notes === undefined ? {} : { notes }) }] } });

/** The slide that a layout makes, without the ids of its elements, and the notices. */
const filled = async (filling: Filling): Promise<[html: string, notices: string[]]> => {
  const deck = await deckWith(filling);
  const { notices }: DeckEditResult = await deck.edit(insert(filling));
  return [(await slideOf(deck, "z")).replaceAll(/ id="(?!z")[^"]+"/gu, ""), notices];
};

const refusal = async (filling: Filling): Promise<string> => {
  const { message }: Failure = await (await deckWith(filling)).refused(insert(filling));
  return message.replace("ops[0] insert: content.slides[0]: ", "");
};

const slide = (...lines: string[]): string => ['<section id="z" style="padding:10px">', ...lines.map((line) => `  ${line}`), "</section>"].join("\n");

const BOXES: [what: string, words: Record<string, string>, html: string][] = [
  ["a picture in an element without classes or a look", { pic: PICTURE }, '<img src="file:quay" alt="q" style="object-fit:cover">'],
  ["a picture with space around it", { pic: ` ${PICTURE} ` }, '<img src="file:quay" alt="q" style="object-fit:cover">'],
  ["a picture with a class", { t: '<img src="file:quay" alt="q" class="round">' }, '<img class="big round" src="file:quay" alt="q" style="object-fit:cover; color:#ff0000">'],
  ["a picture with a look", { t: '<img src="file:quay" alt="q" style="width:10px">' }, '<img class="big" src="file:quay" alt="q" style="width:10px; object-fit:cover; color:#ff0000">'],
  ["a video", { t: '<video src="file:quay"></video>' }, '<video class="big" src="file:quay" style="object-fit:cover; color:#ff0000"></video>'],
  ["a shape", { t: '<shape kind="rect"></shape>' }, '<shape class="big" kind="rect" style="color:#ff0000"></shape>'],
  ["a drawing with something in it", { t: '<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>' }, '<svg class="big" style="color:#ff0000" viewBox="0 0 1 1"><path d="M0 0"/></svg>'],
];

test.for(BOXES)("[DECK-53] %s alone takes the place of the element, with its classes and its look under its own", async ([, words, html]) => {
  expect(await filled({ layout: CARD, words })).toStrictEqual([slide(html), [expect.stringMatching(/^Left out, for nothing was sent for them: /u)]]);
});

const group = (...inner: string[]): string[] => ['<div class="big" style="color:#ff0000; font-weight:700">', ...inner.map((line) => `  ${line}`), "</div>"];

test("[DECK-53] a box beside words or another box goes into the element", async () => {
  expect((await filled({ layout: CARD, words: { t: '<shape kind="rect"/> and more' } }))[0]).toBe(slide(...group('<shape kind="rect"></shape>', "<div>and more</div>")));
  expect((await filled({ layout: CARD, words: { t: `${PICTURE}<img src="file:quay" alt="b">` } }))[0]).toBe(slide(...group('<img src="file:quay" alt="q">', '<img src="file:quay" alt="b">')));
});

test("[DECK-53] an element that gets only spaces is left out, and a notice names it", async () => {
  expect(await filled({ layout: CARD, words: { t: "  ", cap: "x" } })).toStrictEqual([slide("<p>x</p>"), ["Left out, for nothing was sent for them: pic, t of z."]]);
});

test("[DECK-53] notes go in an aside at the end of the slide", async () => {
  expect((await filled({ layout: CARD, words: { cap: "x" }, notes: "<p>n</p>" }))[0]).toBe(slide("<p>x</p>", "<aside><p>n</p></aside>"));
});

test("[DECK-53] the look that a box takes keeps its quotes and ampersands", async () => {
  const layout = '<section style="padding:10px"><p id="a" style="font-family:&quot;A&amp;B&quot;">x</p></section>';

  expect((await filled({ layout, words: { a: PICTURE } }))[0]).toBe(slide(`<img src="file:quay" alt="q" style="object-fit:cover; font-family:'A&amp;B'">`));
  await expect(refusal({ layout: '<section><p id="a" style="font-family:&quot;A;B&quot;">x</p></section>', words: { a: PICTURE }, isMerged: true })).resolves.toMatch(/^words\.a: line 1, column 1, <img id="a">: font-family is ""A;B""/u);
});

test("[DECK-51] [DECK-53] of a layout a person wrote, the section is none to fill, and an element that closes itself holds nothing", async () => {
  expect(await filled({ layout: '<section id="lay" style="padding:10px"><p id="a">x</p></section>', words: { a: "A" }, isMerged: true })).toStrictEqual([slide("<p>A</p>"), []]);
  expect((await filled({ layout: '<section style="padding:10px"><div id="a" class="w"/><p id="b">x</p></section>', words: { a: PICTURE, b: "B" }, isMerged: true }))[0]).toBe(
    slide('<img src="file:quay" alt="q" style="object-fit:cover">', "<p>B</p>"),
  );
});

test("[DECK-54] a fault of a layout a person wrote has its place in the layout, not in the words", async () => {
  await expect(refusal({ layout: '<section><p id="a" style="color:shiny">x</p></section>', words: { a: "A" }, isMerged: true })).resolves.toMatch(/^<p id="a">: color is "shiny"/u);
  await expect(refusal({ layout: '<section><div id="a"></div><canvas></canvas></section>', words: { a: PICTURE }, isMerged: true })).resolves.toMatch(/^<canvas>: A slide has no <canvas>/u);
});
