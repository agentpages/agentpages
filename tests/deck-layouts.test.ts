import { layoutsOf, STARTER_STYLES } from "@agentpages/deck";
import type { DeckFill, DeckOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { saying } from "./support/things-live.ts";
import { elementOf, idsOn, newDeck, orderIn, PILOT, slideOf, themeOf } from "./support/deck-tools.ts";
import { inTurn, op, PAGE } from "./support/store.ts";

const THEME = { theme: true } as const;

const fills = (...slides: DeckFill[]): DeckOp => ({ op: "insert", at: { deck: true }, side: "end", content: { slides } });

const layouts = (set: Record<string, string | null>): DeckOp => ({ op: "set", target: THEME, attrs: { layouts: set } });

const without = (html: string): string => html.replaceAll(/ id="[^"]+"/gu, "");

/** Ten slides, as a small model wrote them at its first try from the description of the tool. */
const TEN: DeckFill[] = [
  { layout: "title", words: { title: "Harbour &amp; Sons", subtitle: "Plan for 2027" } },
  { layout: "section", words: { title: "Where we are" } },
  { layout: "title-body", words: { title: "Three things changed", body: "<ul><li>Costs fell &lt;10%&gt;</li><li>Two ports opened</li><li><b>Ana</b> leads sales</li></ul>" } },
  { layout: "big-number", words: { number: "42%", label: "of orders now come from the app" } },
  { layout: "two-columns", words: { title: "Before and after", left: "<p>Paper forms</p>", right: "<ul><li>One app</li><li>One list</li></ul>" } },
  { layout: "section", words: { title: "What is next" } },
  { layout: "picture-caption", words: { picture: '<img src="file:quay" alt="The quay at dawn">', caption: "Berth 4, June" } },
  { layout: "quote", words: { quote: "It just works.", by: "Mo Li, Rotterdam" }, notes: "Pause here." },
  { layout: "title-body", words: { title: "Budget", body: '<chart>{"mark":"bar","x":"year","y":["cost"]}\n\nyear,cost\n2026,10\n2027,8</chart>' } },
  { layout: "closing", words: { title: "Questions?" } },
];

const withFile = async (html?: string): ReturnType<typeof newDeck> => {
  const deck = await newDeck(html);
  await called(deck.server, ["files_put", { opId: op(5), pageId: PAGE, id: "quay", name: "quay", mimeType: "image/png", blob: "iVBORw0KGgo=" }]);
  return deck;
};

test("[DECK-52] [DECK-53] makes ten slides from the starters in one op", async () => {
  const deck = await withFile();
  const { notices } = await deck.edit(fills(...TEN));
  const order = await orderIn(deck);
  const html = await inTurn(order, async (id) => without(await slideOf(deck, id)));

  expect(order).toHaveLength(10);
  expect(notices).toStrictEqual([saying(/^Slides from these layouts use .*: paper #\w+; ink #\w+; accent #\w+; muted #\w+; head [^;]+; body [^;]+\. To give/u), saying(/^Left out, for nothing was sent for them: subtitle of \w+; subtitle of \w+; subtitle of \w+\.$/u)]);
  expect(html[0]).toContain(">Harbour &amp; Sons</h1>");
  expect(html[1]).not.toContain("What it is about");
  expect(html[2]).toContain("<b>Ana</b>");
  expect(html[6]).toMatch(/<img src="file:quay" alt="The quay at dawn" style="[^"]*object-fit:cover[^"]*">/u);
  expect(html[7]).toContain("<aside><p>Pause here.</p></aside>");
  expect(html[8]).toMatch(/<chart class="body" style="width:100%; height:100%/u);
  await expect(themeOf(deck)).resolves.toContain(".number");
});

test("[DECK-53] a slide from a layout has ids of its own, and stays when the layout changes", async () => {
  const deck = await newDeck();
  await deck.edit(fills({ layout: "quote", id: "q1", words: { quote: "One", by: "A" } }, { layout: "quote", words: { quote: "Two", by: "B" } }));
  const before = await slideOf(deck, "q1");
  const ids = await inTurn(await orderIn(deck), (id) => idsOn(deck, id));
  await deck.edit(layouts({ quote: '<section><h1 id="quote">x</h1></section>' }));
  await deck.edit(layouts({ quote: null }));

  expect(new Set(ids.flat())).toHaveProperty("size", 6);
  expect(ids.flat()).not.toContain("quote");
  await expect(slideOf(deck, "q1")).resolves.toBe(before);
});

test("[DECK-52] a starter takes the styles of the deck where it has them", async () => {
  const deck = await newDeck(PILOT);
  const before = await themeOf(deck);
  await deck.edit(fills({ layout: "title", id: "t", words: { title: "Next year" } }));
  await deck.edit({ op: "set", target: THEME, attrs: { styles: { title: { "font-size": "80px" } } } });

  expect(before).toContain("font-size:120px");
  expect(without(await slideOf(deck, "t"))).toContain('<h1 class="title" style="color:var(--paper)">Next year</h1>');
  await expect(themeOf(deck)).resolves.not.toContain("128px");
});

const OWN = { colors: { paper: "#101820", ink: "#f2ede1", accent: "#f0a63c", muted: "#93a1ab" }, fonts: { head: "Georgia, serif", body: "Arial, sans-serif" } };

test("[DECK-52] the starters take the colors and the fonts of the theme, and say nothing of them", async () => {
  const deck = await newDeck();
  const { notices } = await deck.edit({ op: "set", target: THEME, attrs: OWN }, fills({ layout: "big-number", id: "n", words: { number: "9", label: "days" } }));
  const theme = await themeOf(deck);

  expect(notices).toStrictEqual([]);
  expect(theme).toMatch(/:root\{--accent:#f0a63c; [^}]*--ink:#f2ede1; --muted:#93a1ab; --paper:#101820; --body:Arial, sans-serif; --head:Georgia, serif\}/u);
  expect(theme).toMatch(/section\{background:var\(--paper\); color:var\(--ink\); font-family:var\(--body\)/u);
  expect(theme).toMatch(/h1\{font-family:var\(--head\); [^}]*text-wrap:balance/u);
  expect(theme).toMatch(/h2\{font-family:var\(--head\); [^}]*text-wrap:balance/u);
  expect(theme).toMatch(/\.number\{color:var\(--accent\); font-family:var\(--head\)/u);
});

test("[DECK-52] what all slides of a deck have takes the place of a color or a font that it has not named", async () => {
  const deck = await newDeck();
  const slide = { background: "#101820", color: "#f2ede1", "font-family": "Georgia, serif" };
  const { notices } = await deck.edit({ op: "set", target: THEME, attrs: { kinds: { slide } } }, fills({ layout: "section", id: "n", words: { title: "Costs" } }));

  expect(notices).toContainEqual(saying(/did not have: accent #\w+; muted #\w+\. To give/u));
  expect(without(await slideOf(deck, "n"))).toContain('<h2 class="title" style="color:#101820">Costs</h2>');
  await expect(themeOf(deck)).resolves.toMatch(/section\{background:#101820; color:#f2ede1; font-family:Georgia, serif;/u);
});

const UNPAIRED_SLIDES: readonly [label: string, slide: Record<string, string>][] = [
  ["a gradient ground with light text", { background: "linear-gradient(#101820, #000000)", color: "#ffffff" }],
  ["a dark ground with no text color", { background: "#101820" }],
];

test.for(UNPAIRED_SLIDES)("[DECK-52] a starter adds both paper and ink when slides have %s", async ([, slide]) => {
  const deck = await newDeck();
  const { notices } = await deck.edit({ op: "set", target: THEME, attrs: { kinds: { slide } } }, fills({ layout: "title", id: "t", words: { title: "Hi" } }));
  const placed = without(await slideOf(deck, "t"));

  expect(notices).toContainEqual(saying(/did not have: paper #\w+; ink #\w+; accent/u));
  expect(placed).toMatch(/<section [^>]*background:var\(--ink\)/u);
  expect(placed).toContain('<h1 class="title" style="color:var(--paper)">Hi</h1>');
});

test("[DECK-52] a color token named like a starter font does not leak into font-family", async () => {
  const deck = await newDeck();
  await deck.edit({ op: "set", target: THEME, attrs: { colors: { body: "#222222", head: "#111111" } } }, fills({ layout: "title", id: "t", words: { title: "Hi" } }));
  const theme = await themeOf(deck);

  expect(theme).toContain("--body:#222222");
  expect(theme).toContain("--head:#111111");
  expect(theme).not.toContain("font-family:var(--head)");
  expect(theme).not.toContain("font-family:var(--body)");
});

test("[DECK-52] a font token named like a starter color falls back to the literal color", async () => {
  const deck = await newDeck();
  await deck.edit({ op: "set", target: THEME, attrs: { fonts: { ink: "Georgia" } } }, fills({ layout: "title", id: "t", words: { title: "Hi" } }));

  await expect(slideOf(deck, "t")).resolves.toMatch(/<section [^>]*background:#16262c/u);
  await expect(themeOf(deck)).resolves.toContain("--ink:Georgia");
});

test("[DECK-5] [DECK-52] a starter leaves the slides of a deck as they are, and its words are seen on its ground", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(fills({ layout: "title", id: "t", words: { title: "Next year" } }));
  const slide = without(await slideOf(deck, "t"));

  await expect(themeOf(deck)).resolves.not.toMatch(/^section\{/mu);
  expect(slide).toMatch(/<section [^>]*background:var\(--ink\)/u);
  expect(slide).toContain('<h1 class="title" style="color:var(--paper)">Next year</h1>');
});

test("[DECK-53] a box that holds only what got nothing is left out, and one with something stays", async () => {
  const deck = await newDeck();
  await deck.edit(fills({ layout: "numbers", id: "n", words: { title: "Shops", first: "212", "first-is": "new", second: "31" } }));
  const slide = without(await slideOf(deck, "n"));

  expect(slide.match(/class="figure"/gu)).toHaveLength(2);
  expect(slide.match(/<div style="[^"]*grid-column:/gu)).toHaveLength(3);
});

test("[DECK-53] a layout that got no words is still a slide, with its ground", async () => {
  const deck = await newDeck();
  await deck.edit(fills({ layout: "closing", id: "n" }));

  await expect(slideOf(deck, "n")).resolves.toContain("background:var(--accent)");
});

test("[DECK-51] [DECK-52] keeps a layout of the deck with its styles, and shows it", async () => {
  const deck = await newDeck(PILOT);
  const { notices } = await deck.edit(layouts({ agenda: '<style>.row{color:#333333}</style><section style="padding:96px"><h1 id="heading" class="title">Agenda</h1><p class="row">1</p><p class="row" id="first">x</p></section>' }));
  await deck.edit(fills({ layout: "agenda", id: "t", words: { heading: "Today", first: "Costs" } }));
  const theme = await themeOf(deck);

  expect(notices).toStrictEqual([saying(/^The deck has layouts of its own now: agenda\. .*closing\.$/u)]);
  expect(theme).toContain('@layout agenda\n<section style="padding:96px');
  expect(theme).toContain('<p class="row">1</p>');
  expect(theme).toContain('<h1 id="heading" class="title">Agenda</h1>');
  await expect(deck.read({ kind: "outline" })).resolves.toContain("@layouts agenda(heading, first)\n");
  expect(without(await slideOf(deck, "t"))).toMatch(/<h1 class="title">Today<\/h1>\s+<p class="row">1<\/p>\s+<p class="row">Costs<\/p>/u);
});

const EMPTY: DeckOp = { op: "insert", at: { deck: true }, side: "end", content: { section: { title: "Empty", id: "r" } } };

const REFUSED: [code: string, asked: DeckOp, says: RegExp][] = [
  ["target_none", fills({ layout: "hero" }), /content\.slides\[0\]: .*"hero".*title\(title, subtitle\) .*quote\(quote, by\)/u],
  ["attribute_unknown", fills({ layout: "quote", words: { quote: "a" } }, { layout: "quote", words: { text: "a" } }), /content\.slides\[1\]: .*no text\. It has: quote, by\./u],
  ["style_value", fills({ layout: "quote", words: { quote: 'one\n<b style="color:shiny">x</b>' } }), /words\.quote: line 2, column 11, <b>: color is "shiny"/u],
  ["style_value", fills({ layout: "title-body", words: { body: '<svg style="color:shiny"></svg>' } }), /words\.body: line 1, column 1, <svg[^:]*>: color is "shiny"/u],
  ["words_box", fills({ layout: "quote", words: { quote: "a" }, notes: "<ul><li>x</li></ul>" }), /notes: line 1, column 1, <ul>: Notes are/u],
  ["id_taken", fills({ layout: "quote", id: "s1", words: { quote: "a" } }), /s1/u],
  ["op_form", { op: "insert", at: { slide: "s1" }, side: "end", content: { slides: [{ layout: "quote" }] } }, /Elements are sent as html/u],
  ["op_form", layouts({ two: "<section></section><section></section>" }), /layouts: two: It has 2 slides/u],
  ["op_form", layouts({ a: '<section><div id="x"><p id="y">a</p><p>b</p></div></section>' }), /"y" is in another/u],
  ["op_form", layouts({ a: "<section><p>b</p><aside>n</aside></section>" }), /no notes/u],
  ["tag_unknown", layouts({ a: "<section><marquee>b</marquee></section>" }), /layouts: a: line 1, column 10, <marquee>/u],
  ["attribute_value", { op: "set", target: THEME, attrs: { layouts: { a: 3 } } }, /takes the HTML of one <section>, or null/u],
  ["target_none", { op: "delete", target: { section: "zz" } }, /no section "zz"/u],
  ["target_none", { op: "insert", at: { deck: true }, side: "end", content: { section: { title: "x", slides: ["s9"] } } }, /content\.section: .*"s9"/u],
  ["op_form", { op: "copy", target: { section: "r" }, to: { deck: true }, side: "end" }, /not copied/u],
  ["op_form", { op: "set", target: { section: "r" }, style: { color: "#000000" } }, /a section has none/u],
  ["op_form", { op: "move", target: { element: "a" }, to: { section: "r" }, side: "end" }, /Elements go beside/u],
  ["op_form", { op: "move", target: { section: "r" }, to: { slide: "s1" }, side: "end" }, /Slides go beside/u],
  ["parent_unfit", { op: "insert", at: { section: "r" }, side: "end", content: { section: { title: "In" } } }, /r/u],
  ["attribute_unknown", { op: "set", target: { section: "r" }, attrs: { name: "x" } }, /title/u],
];

test.each(REFUSED.map((row): [string, typeof row] => [JSON.stringify(row[1]), row]))("[DECK-51] [DECK-54] [DECK-55] refuses what no layout and no section has or can hold: %s", async (_title, [code, asked, says]) => {
  const deck = await newDeck(PILOT);
  await deck.edit(EMPTY);

  await expect(deck.refused(asked)).resolves.toMatchObject({ code, message: saying(says) });
});

test("[DECK-49] a layout counts as one that names a colour", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(layouts({ a: '<section><p id="x" style="color:var(--accent)">a</p></section>' }));

  await expect(deck.refused({ op: "set", target: THEME, attrs: { colors: { accent: null }, styles: { caption: { color: "#000000" } } } })).resolves.toMatchObject({ code: "token_none", message: saying(/these name it: the layout a\./u) });
});

test("[DECK-38] says which notes a set writes over, and nothing when there were none or the same", async () => {
  const deck = await newDeck(PILOT);
  const setting = async (notes: string | null): Promise<string[]> => (await deck.edit({ op: "set", target: { slides: ["s1", "s2"] }, attrs: { notes } })).notices;

  await expect(setting("<p>Pause <b>here</b>.</p>")).resolves.toStrictEqual(["The notes of s1 were others, and state_history of s1 in words has them: <aside><p>Welcome all.</p></aside>"]);
  await deck.edit({ op: "set", target: { slide: "s2" }, attrs: { notes: null } });
  await expect(setting("Pause <b>here</b>.")).resolves.toStrictEqual([]);
});

test("[DECK-38] sets and clears the notes of a slide, and changes nothing else of it", async () => {
  const deck = await newDeck(PILOT);
  const before = await elementOf(deck, "a");
  await deck.edit({ op: "set", target: { slide: "s1" }, attrs: { notes: "<p>One.</p><p>Two <b>now</b>.</p>" } });

  await expect(slideOf(deck, "s1")).resolves.toContain("<aside><p>One.</p><p>Two <b>now</b>.</p></aside>");
  await expect(elementOf(deck, "a")).resolves.toBe(before);
  await deck.edit({ op: "set", target: { slide: "s1" }, attrs: { notes: null } });
  await expect(slideOf(deck, "s1")).resolves.not.toContain("<aside>");
  await expect(deck.refused({ op: "set", target: { slide: "s1" }, attrs: { notes: '<b style="color:shiny">x</b>' } })).resolves.toMatchObject({ code: "style_value", message: saying(/attrs: notes: line 1, column 11/u) });
  await expect(deck.refused({ op: "set", target: { slide: "s1" }, attrs: { notes: 3 } })).resolves.toMatchObject({ code: "attribute_value" });
  await expect(deck.refused({ op: "set", target: { element: "a" }, attrs: { notes: "x" } })).resolves.toMatchObject({ code: "attribute_unknown" });
});

test("[DECK-55] groups slides in a section, renames it, adds to it, moves it and takes it away without them", async () => {
  const deck = await newDeck(PILOT);
  const { text } = await deck.edit({ op: "insert", at: { deck: true }, side: "start", content: { section: { title: "Results", slides: ["s3", "s2"], id: "r" } } });
  expect(text).toContain('@order s3 s2 s1\n@section r "Results" of 2 slides');
  await deck.edit({ op: "set", target: { section: "r" }, attrs: { title: "What we saw" } }, { op: "insert", at: { section: "r" }, side: "end", content: { html: '<section id="s4"><p>x</p></section>' } });
  await expect(deck.read({ kind: "outline" })).resolves.toContain('@section r "What we saw" of 3 slides');
  await deck.edit({ op: "move", target: { section: "r" }, to: { slide: "s1" }, side: "after" });
  await expect(orderIn(deck)).resolves.toStrictEqual(["s1", "s3", "s2", "s4"]);
  const { text: after } = await deck.edit({ op: "delete", target: { section: "r" } });

  expect(after).toContain("@gone r");
  await expect(orderIn(deck)).resolves.toStrictEqual(["s1", "s3", "s2", "s4"]);
});

test("[DECK-52] an editor offers the same starters, which name only styles that come with them", () => {
  const starters = layoutsOf({ layouts: {} });
  const named = Object.values(starters).flatMap((html) => [...html.matchAll(/class="([^"]+)"/gu)].map(([, name = ""]) => name));

  expect(Object.keys(starters)).toStrictEqual(["title", "section", "title-body", "two-columns", "wide", "numbers", "big-number", "picture-caption", "quote", "closing"]);
  expect(new Set(named)).toStrictEqual(new Set(STARTER_STYLES.keys()));
});
