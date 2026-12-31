import { expect, test } from "vitest";
import { newDeck, PILOT, slides } from "./support/deck-tools.ts";
import { filled, PILOT_IDS, sectionOf, themed } from "./support/deck-tools-ops.ts";
import { editsOf, outcomeOf, shownBy, withNewIds } from "./support/deck-tools-said.ts";

const NAMED = [
  '<section id="t1"><h2 id="x1">two</h2><h1 id="x2">one</h1></section>',
  '<section id="t2"><h3 id="x3">three</h3><h2 id="x4">two</h2></section>',
  '<section id="t3"><p id="x5">plain</p><h3 id="x6">three</h3></section>',
  '<section id="t4"><shape id="x7" kind="rect"></shape><p id="x8"></p><p id="x9">words</p></section>',
  '<section id="t5"><shape id="y1" kind="rect"></shape></section>',
  '<section id="t6"><p id="y2">A title that is longer than forty-eight letters, by far</p></section>',
].join("");

test("[DECK-42] a slide is called by its largest heading, else its first words, and says how many elements and which section it has", async () => {
  const deck = await newDeck(NAMED);
  await deck.edit(sectionOf("q1", "t1"), { op: "set", target: { slide: "t2" }, attrs: { skipped: true } });

  expect(await shownBy(deck, { kind: "outline" })).toMatchInlineSnapshot(`
    "@deck {}
    @layouts title(title, subtitle) section(title, subtitle) title-body(title, body) two-columns(title, left, right) wide(title, main) numbers(title, first, first-is, second, second-is, third, third-is, fourth, fourth-is) big-number(number, label) picture-caption(picture, caption) quote(quote, by) closing(title, subtitle)
    @section q1 "Part q1" of 1 slide
    @t2 hash 2 elements "two" skipped
    @t3 hash 2 elements "three"
    @t4 hash 3 elements "words"
    @t5 hash 1 element
    @t6 hash 1 element "A title that is longer than forty-eight letters,…"
    @t1 hash 2 elements "one" [q1 "Part q1"]"
  `);
});

test("[DECK-40] an edit names the sections that it changed and those that are gone, and no other", async () => {
  expect(await editsOf([[sectionOf("q1", "s1"), sectionOf("q2", "s2")], [{ op: "set", target: { slide: "s3" }, attrs: { skipped: true } }], [{ op: "delete", target: { section: "q1" } }]])).toMatchInlineSnapshot(`
    [
      "@order s3 s1 s2
    @section q1 "Part q1" of 1 slide
    @section q2 "Part q2" of 1 slide
    @s1 hash 2 elements "Kestrel pilot" [q1 "Part q1"]
    @s2 hash 5 elements "Six weeks" [q2 "Part q2"]",
      "@s3 hash 2 elements "Next" skipped",
      "@gone q1
    @s1 hash 2 elements "Kestrel pilot"",
    ]
  `);
});

test("[DECK-55] a section that is deleted leaves its slides where they are, and other sections as they were", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(sectionOf("q1", "s2"), sectionOf("q2", "s3"));
  await deck.edit({ op: "delete", target: { section: "q1" } });

  expect(await shownBy(deck, { kind: "outline" })).toMatchInlineSnapshot(`
    "@deck {}
    @layouts title(title, subtitle) section(title, subtitle) title-body(title, body) two-columns(title, left, right) wide(title, main) numbers(title, first, first-is, second, second-is, third, third-is, fourth, fourth-is) big-number(number, label) picture-caption(picture, caption) quote(quote, by) closing(title, subtitle)
    @section q2 "Part q2" of 1 slide
    @s1 hash 2 elements "Kestrel pilot"
    @s2 hash 5 elements "Six weeks"
    @s3 hash 2 elements "Next" [q2 "Part q2"]"
  `);
});

test("[DECK-55] a section is added with the slides it names, and without any", async () => {
  const deck = await newDeck(PILOT);
  const said = await outcomeOf(deck, [{ op: "insert", at: { deck: true }, side: "start", content: { section: { title: "Empty" } } }, sectionOf("q2", "s3", "s1")]);

  expect(await withNewIds(deck, { texts: [said], had: PILOT_IDS })).toMatchInlineSnapshot(`
    [
      "@order s2 s3 s1
    @section new1 "Empty" of 0 slides
    @section q2 "Part q2" of 2 slides
    @s3 hash 2 elements "Next" [q2 "Part q2"]
    @s1 hash 2 elements "Kestrel pilot" [q2 "Part q2"]",
    ]
  `);
});

test("[DECK-42] a search finds words whatever their case and spacing, with a few words around them", async () => {
  const long = `${"far ".repeat(12)}needle${" away".repeat(12)}`;
  const deck = await newDeck(`<section id="s1"><p id="a">${long}</p><p id="b">short needle</p><aside><p>A needle in the notes</p></aside></section>`);

  expect(await Promise.all([shownBy(deck, { kind: "search", text: "NEEDLE" }), shownBy(deck, { kind: "search", text: " Short  needle " }), shownBy(deck, { kind: "search", text: "pin" })])).toMatchInlineSnapshot(`
    [
      "@s1 @a p "…far far far far far far far far needle away away away away away away a…"
    @s1 @b p "short needle"
    @s1 notes "A needle in the notes"",
      "@s1 @b p "short needle"",
      "Nothing in the deck says "pin".",
    ]
  `);
});

test("[DECK-42] [DECK-52] the theme shows the layouts of the deck after its CSS, and the first layouts say that the starters are gone", async () => {
  const deck = await newDeck(PILOT);
  const said = await outcomeOf(deck, [themed({ layouts: { agenda: '<section><h2 id="title" class="title">Agenda</h2></section>', end: '<section><p id="by">Bye</p></section>' } })]);

  expect([said, await shownBy(deck, { kind: "theme" })]).toMatchInlineSnapshot(`
    [
      "@theme changed
    notice: The deck has layouts of its own now: agenda, end. Those it had before any was set are not there any more: title, section, title-body, two-columns, wide, numbers, big-number, picture-caption, quote, closing.",
      "<style>
    :root{--accent:#cc3311; --ink:#102030}
    .title{color:var(--ink); font-size:120px}
    .caption{color:var(--accent); font-size:28px}
    </style>
    @layout agenda
    <section>
      <h2 id="title" class="title">Agenda</h2>
    </section>
    @layout end
    <section>
      <p id="by">Bye</p>
    </section>",
    ]
  `);
});

test("[DECK-52] a deck is told that the starters are gone only when it gets its first layout", async () => {
  expect(
    await editsOf([
      [themed({ layouts: { agenda: null } }), { op: "set", target: { deck: true }, attrs: { title: "Pilot" } }],
      [themed({ layouts: { agenda: '<section><h2 id="title">Agenda</h2></section>', end: null } })],
      [themed({ layouts: { end: '<section><p id="by">Bye</p></section>' } })],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "@deck {"title":"Pilot"}",
      "@theme changed
    notice: The deck has layouts of its own now: agenda, end. Those it had before any was set are not there any more: title, section, title-body, two-columns, wide, numbers, big-number, picture-caption, quote, closing.",
      "@theme changed",
    ]
  `);
});

test("[DECK-53] a slide from a layout has what was sent for it, and a notice names what got nothing", async () => {
  const deck = await newDeck(PILOT);
  const said = [
    await outcomeOf(deck, [filled({ layout: "title-body", id: "n1" }, { layout: "two-columns", id: "n2", words: { title: "Two" } })]),
    await outcomeOf(deck, [filled({ layout: "quote", id: "n3", words: { quote: "Said", by: "Ana" }, notes: "<p>Say it slowly</p>" })]),
  ];

  expect(await withNewIds(deck, { texts: [...said, await shownBy(deck, { kind: "slide", id: "n3" })], had: [...PILOT_IDS, "n1", "n2", "n3"] })).toMatchInlineSnapshot(`
    [
      "@theme changed
    @order s1 s2 s3 n1 n2
    @n1 hash 0 elements
    @n2 hash 1 element "Two"
    notice: Slides from these layouts use the colors paper, ink, accent and muted and the fonts head and body. The theme got those it did not have: paper #f7f3ea; muted #586569; head Avenir Next, Segoe UI, Roboto, Helvetica Neue, sans-serif; body Avenir Next, Segoe UI, Roboto, Helvetica Neue, sans-serif. To give the deck its own look, set them in the theme.
    notice: Left out, for nothing was sent for them: title, body of n1; left, right of n2.",
      "@theme changed
    @order s1 s2 s3 n1 n2 n3
    @n3 hash 3 elements "Said"",
      "@n3 hash 3 elements "Said"
    @new1 hash group of 2
    <section id="n3" style="padding:104px 120px; display:flex; flex-direction:column; justify-content:center; background:var(--paper); color:var(--ink); font-family:var(--body); font-size:44px; line-height:1.35">
      <div id="new1" style="padding-left:64px; display:flex; flex-direction:column; row-gap:48px; border-left:16px solid var(--accent)">
        <p id="new2" class="quote">Said</p>
        <p id="new3" class="label">Ana</p>
      </div>
      <aside><p>Say it slowly</p></aside>
    </section>",
    ]
  `);
});

test("[DECK-38] a set of the theme does colours and fonts before the styles that name them, and styles before the layouts", async () => {
  expect(await editsOf([[themed({ layouts: { agenda: '<section><h2 id="title" class="lead">Agenda</h2></section>' }, styles: { lead: { color: "var(--rose)" } }, colors: { rose: "#ff00aa" } })]])).toMatchInlineSnapshot(`
    [
      "@theme changed
    notice: The theme has a new style, lead.
    notice: The deck has layouts of its own now: agenda. Those it had before any was set are not there any more: title, section, title-body, two-columns, wide, numbers, big-number, picture-caption, quote, closing.",
    ]
  `);
});

const RESTYLED = `<style>:root { --ink: #102030 } .title { font-size: 120px; color: var(--ink) } .spare { opacity: 0.5 }</style>
<section id="s1"><h1 id="a" class="title" style="color:#000000;font-size:100px">Kestrel</h1><h1 id="b" class="title" style="color:#111111">Pilot</h1><p id="d" class="spare">x</p><p id="e" class="spare">y</p></section>`;

test("[DECK-43] [DECK-50] a restyle names who keeps a value of their own", async () => {
  expect(await editsOf([[themed({ styles: { title: { "font-size": "90px" } } })], [themed({ styles: { title: { "font-size": "80px", color: "#222222" } } })]], RESTYLED)).toMatchInlineSnapshot(`
    [
      "@theme changed
    notice: These keep what they have of their own over the theme: a font-size. Set it to null on them to let the theme through.",
      "@theme changed
    notice: These keep what they have of their own over the theme: a color font-size, b color. Set it to null on them to let the theme through.",
    ]
  `);
});

test("[DECK-43] [DECK-50] a style that is gone is named with those that had it", async () => {
  expect(
    await editsOf([[{ op: "set", target: { element: "e" }, attrs: { class: null } }, { op: "delete", target: { element: "d" }, force: true }], [themed({ styles: { spare: null } })], [themed({ styles: { title: null } })]], RESTYLED),
  ).toMatchInlineSnapshot(`
    [
      "@s1 hash 3 elements "Kestrel"
    @e hash p "y"
    @gone d",
      "@theme changed",
      "@theme changed
    notice: The style title is gone, and these had it: a, b.",
    ]
  `);
});

test("[DECK-4] the first slides of a deck give the kinds of the theme what their elements share, and bring fonts", async () => {
  const deck = await newDeck();
  const said = await outcomeOf(deck, [slides('<style>:root { --serif: Georgia, serif } h2 { color: #ff0000; font-family: var(--serif) }</style><section id="s1"><h2 id="a">One</h2><h2 id="b">Two</h2></section>')]);

  expect([said, await shownBy(deck, { kind: "theme" })]).toMatchInlineSnapshot(`
    [
      "@theme changed
    @order s1
    @s1 hash 2 elements "One"",
      "<style>
    :root{--serif:Georgia, serif}
    h2{color:#ff0000; font-family:var(--serif)}
    </style>",
    ]
  `);
});
