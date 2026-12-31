import { expect, test } from "vitest";
import { newDeck, PILOT } from "./support/deck-tools.ts";
import { PILOT_IDS, rewritten, sectionOf } from "./support/deck-tools-ops.ts";
import { editsOf, outcomeOf, shownBy, withNewIds } from "./support/deck-tools-said.ts";

test("[DECK-38] class names styles with any space between, and takes away those it does not name", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "set", target: { elements: ["a", "b"] }, attrs: { class: " caption   title " } }, { op: "set", target: { element: "d" }, attrs: { class: "title" } });

  expect(await Promise.all([shownBy(deck, { kind: "element", id: "a" }), shownBy(deck, { kind: "element", id: "d" })])).toMatchInlineSnapshot(`
    [
      "@a hash h1 "Kestrel pilot"
    <h1 id="a" class="title caption">Kestrel pilot</h1>",
      "@d hash p "Two teams"
    <p id="d" class="title">Two teams</p>",
    ]
  `);
});

test("[DECK-38] notes are set on slides, and those they had are in a notice", async () => {
  expect(await editsOf([[{ op: "set", target: { slides: ["s1", "s2"] }, attrs: { notes: "<p>Fresh</p>" } }], [{ op: "set", target: { slide: "s1" }, attrs: { notes: null, skipped: true } }]])).toMatchInlineSnapshot(`
    [
      "@s1 hash 2 elements "Kestrel pilot"
    @s2 hash 5 elements "Six weeks"
    notice: The notes of s1 were others, and state_history of s1 in words has them: <aside><p>Welcome all.</p></aside>",
      "@s1 hash 2 elements "Kestrel pilot" skipped
    notice: The notes of s1 were others, and state_history of s1 in words has them: <aside><p>Fresh</p></aside>",
    ]
  `);
});

test("[DECK-37] elements go to another slide with their ids, and back under new ones", async () => {
  const deck = await newDeck(PILOT);
  const said = [
    await outcomeOf(deck, [{ op: "move", target: { elements: ["a", "b"] }, to: { slide: "s3" }, side: "start" }]),
    await outcomeOf(deck, [{ op: "move", target: { element: "a" }, to: { slide: "s1" }, side: "end" }]),
    await outcomeOf(deck, [{ op: "move", target: { slide: "s1" }, to: { element: "c" }, side: "before" }]),
  ];

  expect(await withNewIds(deck, { texts: said, had: PILOT_IDS })).toMatchInlineSnapshot(`
    [
      "@s1 hash 0 elements
    @s3 hash 4 elements "Kestrel pilot"
    @a hash h1 "Kestrel pilot"
    @b hash p "Spring"",
      "@s1 hash 1 element "Kestrel pilot"
    @new1 hash h1 "Kestrel pilot"
    @s3 hash 3 elements "Next"
    @gone a
    notice: a is new1 now: the slide s1 had another a before.",
      "InvalidParams op_form: ops[0] move: to: Slides go beside a slide or a section, or to the start or end of a section or of { deck: true }. A section goes in no other.",
    ]
  `);
});

test("[DECK-31] a copy of elements has new ids, copies what is in another of them once, and its lines lead to the copies", async () => {
  const deck = await newDeck('<section id="s1"><div id="g"><p id="e">one</p><p id="f">two</p></div><p id="b">Spring</p><line id="l" from="e" to="b.left"><line id="m" from="1,2" to="b"></section><section id="s3"><p id="h">Next</p></section>');
  await deck.edit({ op: "copy", target: { elements: ["g", "e", "b", "l", "m"] }, to: { slide: "s3" }, side: "end" });

  expect(await withNewIds(deck, { texts: [await shownBy(deck, { kind: "slide", id: "s3" })], had: ["s1", "s3", "g", "e", "f", "b", "l", "m", "h"] })).toMatchInlineSnapshot(`
    [
      "@s3 hash 7 elements "Next"
    @h hash p "Next"
    @new1 hash group of 2
    @new2 hash p "Spring"
    @new3 hash line
    @new4 hash line
    <section id="s3">
      <p id="h">Next</p>
      <div id="new1">
        <p id="new5">one</p>
        <p id="new6">two</p>
      </div>
      <p id="new2">Spring</p>
      <line id="new3" from="new5" to="new2.left">
      <line id="new4" from="1,2" to="new2">
    </section>",
    ]
  `);
});

test("[DECK-31] a copy of a slide is skipped when that slide is, and a section is not copied", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "set", target: { slide: "s2" }, attrs: { skipped: true } }, sectionOf("q1", "s3"));
  const said = [await outcomeOf(deck, [{ op: "copy", target: { slides: ["s1", "s2"] }, to: { deck: true }, side: "start" }]), await outcomeOf(deck, [{ op: "copy", target: { section: "q1" }, to: { deck: true }, side: "end" }])];

  expect(await withNewIds(deck, { texts: said, had: PILOT_IDS })).toMatchInlineSnapshot(`
    [
      "@order new1 new2 s1 s2 s3
    @new1 hash 2 elements "Kestrel pilot"
    @new2 hash 5 elements "Six weeks" skipped",
      "InvalidParams op_form: ops[0] copy: A section is not copied. Copy its slides, and insert a section with them.",
    ]
  `);
});

test("[DECK-7] deletes elements of several slides at once", async () => {
  expect(await editsOf([[{ op: "delete", target: { elements: ["a", "e", "i"] }, force: true }]])).toMatchInlineSnapshot(`
    [
      "@s1 hash 1 element "Spring"
    @s2 hash 4 elements "Six weeks"
    @g hash group of 1
    @s3 hash 1 element "Next"
    @gone a
    @gone e
    @gone i",
    ]
  `);
});

test("[DECK-36] a replace of an element keeps its id in the first new one of its kind, unless one brings it", async () => {
  const deck = await newDeck(PILOT);
  const said = [
    await outcomeOf(deck, [rewritten({ element: "a" }, '<shape id="k" kind="rect"></shape><h1>New</h1>')]),
    await outcomeOf(deck, [rewritten({ element: "b" }, '<p>x</p><p id="b">Fall</p>')]),
    await outcomeOf(deck, [rewritten({ element: "g" }, '<div id="g"><p id="f">two</p><p id="m">three</p></div>')]),
  ];

  expect(await withNewIds(deck, { texts: said, had: PILOT_IDS })).toMatchInlineSnapshot(`
    [
      "@s1 hash 3 elements "New"
    @k hash shape
    @a hash h1 "New"",
      "@s1 hash 4 elements "New"
    @new1 hash p "x"
    @b hash p "Fall"",
      "@s2 hash 5 elements "Six weeks"
    @g hash group of 2
    @m hash p "three"
    @gone e",
    ]
  `);
});

test("[DECK-36] what a replaced element held is gone, and what others hold stays", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(rewritten({ element: "g" }, '<div id="g"><p id="m">three</p></div>'), rewritten({ element: "a" }, "<h1>New</h1>"));

  expect(await Promise.all([shownBy(deck, { kind: "slide", id: "s1" }), shownBy(deck, { kind: "slide", id: "s2" })])).toMatchInlineSnapshot(`
    [
      "@s1 hash 2 elements "New"
    @a hash h1 "New"
    @b hash p "Spring"
    <section id="s1">
      <h1 id="a">New</h1>
      <p id="b" class="caption">Spring</p>
      <aside><p>Welcome all.</p></aside>
    </section>",
      "@s2 hash 4 elements "Six weeks"
    @c hash h1 "Six weeks"
    @d hash p "Two teams"
    @g hash group of 1
    <section id="s2">
      <h1 id="c" class="title">Six weeks</h1>
      <p id="d" class="caption">Two teams</p>
      <div id="g">
        <p id="m">three</p>
      </div>
    </section>",
    ]
  `);
});

test("[DECK-36] [DECK-43] a replace of a slide that drops its notes says so, and its other sections follow it", async () => {
  expect(
    await editsOf([
      [rewritten({ slide: "s1" }, '<section><h1 id="a">Kestrel</h1></section><section id="s9"><p id="z">Next</p></section>')],
      [rewritten({ slide: "s9" }, '<section><p id="z">Now</p><aside><p>Ask</p></aside></section>')],
      [rewritten({ slide: "s9" }, '<section><p id="z">Later</p><aside><p>Ask again</p></aside></section>')],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "@order s1 s9 s2 s3
    @s1 hash 1 element "Kestrel"
    @a hash h1 "Kestrel"
    @s9 hash 1 element "Next"
    @gone b
    notice: This dropped the notes of s1. To keep them, send them in an <aside> in its <section>.",
      "@s9 hash 1 element "Now"
    @z hash p "Now"",
      "@s9 hash 1 element "Later"
    @z hash p "Later"",
    ]
  `);
});

test("[DECK-36] a replace of a slide puts the elements it keeps in their new order", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(rewritten({ slide: "s2" }, '<section><h1 id="c" class="title">Six weeks</h1><div id="g"><p id="e">one</p><p id="f">two</p></div><p id="d" class="caption">Two teams</p></section>'));

  expect(await shownBy(deck, { kind: "slide", id: "s2" })).toMatchInlineSnapshot(`
    "@s2 hash 5 elements "Six weeks"
    @c hash h1 "Six weeks"
    @g hash group of 2
    @d hash p "Two teams"
    <section id="s2">
      <h1 id="c" class="title">Six weeks</h1>
      <div id="g">
        <p id="e">one</p>
        <p id="f">two</p>
      </div>
      <p id="d" class="caption">Two teams</p>
    </section>"
  `);
});

test("[DECK-34] elements go in with notes, and beside a table", async () => {
  const deck = await newDeck('<section id="s1"><table id="t"><tr><td>a</td></tr></table><aside><p>Welcome</p></aside></section>');
  await deck.edit({ op: "insert", at: { slide: "s1" }, side: "end", content: { html: '<p id="y">x</p><aside><p>More</p></aside>' } }, { op: "insert", at: { element: "t" }, side: "after", content: { html: '<p id="z">after</p>' } });

  expect(await shownBy(deck, { kind: "slide", id: "s1" })).toMatchInlineSnapshot(`
    "@s1 hash 3 elements "a"
    @t hash table "a"
    @z hash p "after"
    @y hash p "x"
    <section id="s1">
      <table id="t">
        <tr><td>a</td></tr>
      </table>
      <p id="z">after</p>
      <p id="y">x</p>
      <aside><p>Welcome</p><p>More</p></aside>
    </section>"
  `);
});
