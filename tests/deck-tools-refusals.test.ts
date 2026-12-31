import { expect, test } from "vitest";
import { newDeck, PILOT, slides } from "./support/deck-tools.ts";
import { editOf, outcomeOf } from "./support/deck-tools-said.ts";

const into = (html: string): unknown => ({ op: "insert", at: { slide: "s2" }, side: "end", content: { html } });

const theme = (attrs: unknown): unknown => ({ op: "set", target: { theme: true }, attrs });

const eachOf = (edits: unknown[][], html = PILOT): Promise<string[]> => Promise.all(edits.map((ops) => editOf(ops, html)));

test("[DECK-7] a delete or a replace without the hashes of what it takes away is refused with what is there now", async () => {
  expect(
    await eachOf([
      [{ op: "delete", target: { slide: "s1" } }],
      [{ op: "delete", target: { elements: ["a", "c"] }, ifHash: "old" }],
      [{ op: "delete", target: { elements: ["a", "c"] }, ifHash: ["old", "older"] }],
      [{ op: "replace", target: { element: "e" }, content: { html: "<p>x</p>" } }],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams guard_missing: ops[0] delete: ifHash: it has 0 hashes, and takes one for each of s1. Look at what is there in \`current\`. If it may go, send ifHash: "hash", or force: true.
    current:
    @s1 hash 2 elements "Kestrel pilot"
    @a hash h1 "Kestrel pilot"
    @b hash p "Spring"
    <section id="s1">
      <h1 id="a" class="title">Kestrel pilot</h1>
      <p id="b" class="caption">Spring</p>
      <aside><p>Welcome all.</p></aside>
    </section>",
      "InvalidParams guard_missing: ops[0] delete: ifHash: it has 1 hashes, and takes one for each of a, c. Look at what is there in \`current\`. If it may go, send ifHash: ["hash","hash"], or force: true.
    current:
    @a hash h1 "Kestrel pilot"
    <h1 id="a" class="title">Kestrel pilot</h1>
    @c hash h1 "Six weeks"
    <h1 id="c" class="title">Six weeks</h1>",
      "Conflict guard_mismatch: ops[0] delete: ifHash: a, c changed since it was read: the hashes are old, older, and now hash, hash. Look at what is there in \`current\`. If it may go, send ifHash: ["hash","hash"], or force: true.
    current:
    @a hash h1 "Kestrel pilot"
    <h1 id="a" class="title">Kestrel pilot</h1>
    @c hash h1 "Six weeks"
    <h1 id="c" class="title">Six weeks</h1>",
      "InvalidParams guard_missing: ops[0] replace: ifHash: it has 0 hashes, and takes one for each of e. Look at what is there in \`current\`. If it may go, send ifHash: "hash", or force: true.
    current:
    @e hash p "one"
    <p id="e">one</p>",
    ]
  `);
});

test("[DECK-7] what an earlier op of the edit made needs no hash", async () => {
  expect(
    await eachOf([
      [into('<p id="y">y</p><p id="z">z</p>'), { op: "delete", target: { element: "z" } }],
      [slides('<section id="s8"><p id="y">y</p></section><section id="s9"><p id="z">z</p></section>'), { op: "delete", target: { slide: "s9" } }],
      [into('<p id="z">z</p>'), { op: "delete", target: { element: "z" }, ifHash: "made" }],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "@s2 hash 6 elements "Six weeks"
    @y hash p "y"",
      "@order s1 s2 s3 s8
    @s8 hash 1 element "y"",
      "InvalidParams no_change: This changes nothing: the deck is already what the ops make it. If that is what you want, it is done.",
    ]
  `);
});

test("[DECK-8] a target that is not there is refused with those there are", async () => {
  const many = await newDeck(`<section id="s1">${Array.from({ length: 31 }, (_, at) => `<p id="p${String(at)}">${String(at)}</p>`).join("")}</section>`);
  expect([
    ...(await eachOf([
      [{ op: "move", target: { slide: "s9" }, to: { deck: true }, side: "end" }],
      [{ op: "insert", at: { element: "zz" }, side: "after", content: { html: "<p>x</p>" } }],
      [{ op: "delete", target: { element: "zz" }, force: true }],
      [{ op: "set", target: { where: { section: "q" } }, style: { opacity: "1" } }],
      [{ op: "set", target: { where: { slide: "s9" } }, style: { opacity: "1" } }],
      [{ op: "set", target: { where: { kind: "box" } }, style: { opacity: "1" } }],
      [{ op: "insert", at: { section: "q" }, side: "end", content: { html: "<section><p>x</p></section>" } }],
      [{ op: "insert", at: { slide: "s9" }, side: "end", content: { html: "<p>x</p>" } }],
      [{ op: "insert", at: { deck: true }, side: "after", content: { html: "<section><p>x</p></section>" } }],
      [{ op: "insert", at: { element: "c" }, side: "end", content: { html: "<p>x</p>" } }],
      [{ op: "set", target: { element: "a" }, attrs: { class: "huge" } }],
    ])),
    await outcomeOf(many, [{ op: "delete", target: { element: "zz" }, force: true }]),
  ]).toMatchInlineSnapshot(`
    [
      "Conflict target_none: ops[0] move: target: There is no slide "s9" in the deck. There are: s1, s2, s3.",
      "Conflict target_none: ops[0] insert: at: There is no element "zz" in the deck. There are: a, b, c, d, g, e, f, h, i. The outline and a slide read with deck_read have the ids.",
      "Conflict target_none: ops[0] delete: target: There is no element "zz" in the deck. There are: a, b, c, d, g, e, f, h, i. The outline and a slide read with deck_read have the ids.",
      "Conflict target_none: ops[0] set: target.where: There is no section "q" in the deck. There are none.",
      "Conflict target_none: ops[0] set: target.where: There is no slide "s9" in the deck. There are: s1, s2, s3.",
      "InvalidParams kind_unknown: ops[0] set: target.where: kind is "box", and takes one of text, group, picture, video, shape, line, chart, drawing, frame.",
      "Conflict target_none: ops[0] insert: at: There is no section "q" in the deck. There are none.",
      "Conflict target_none: ops[0] insert: at: There is no slide "s9" in the deck. There are: s1, s2, s3.",
      "InvalidParams op_form: ops[0] insert: at: side is "after", and for { deck: true } takes "start" or "end".",
      "InvalidParams parent_unfit: ops[0] insert: at: c is a text and holds no text. A text stands in none or in: group, shape.",
      "InvalidParams style_unknown: ops[0] set: attrs: The theme has no style "huge". There are: title, caption. A set of { theme: true } adds one.",
      "Conflict target_none: ops[0] delete: target: There is no element "zz" in the deck. There are: p0, p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, p12, p13, p14, p15, p16, p17, p18, p19, p20, p21, p22, p23, p24, p25, p26, p27, p28, p29 and more. The outline and a slide read with deck_read have the ids.",
    ]
  `);
});

test("[DECK-8] a set of slides and elements is refused with the field and what it takes", async () => {
  expect(
    await eachOf([
      [{ op: "set", target: { element: "a" }, attrs: { class: 3 } }],
      [{ op: "set", target: { element: "a" }, attrs: { skipped: true } }],
      [{ op: "set", target: { element: "a" }, attrs: { notes: "<p>n</p>" } }],
      [{ op: "set", target: { slide: "s1" }, attrs: { notes: 3 } }],
      [{ op: "set", target: { slide: "s1" }, attrs: { color: "#ff0000" } }],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams attribute_value: ops[0] set: attrs: class is 3, and takes names of styles with a space between, or null. There are: title, caption.",
      "InvalidParams attribute_unknown: ops[0] set: attrs: a: There is no skipped here. There are: tag, step, enter, locked, lang, dir, position, left, top, right, bottom, z-index, width, height, max-width, min-height, margin-top, margin-right, margin-bottom, margin-left, padding-top, padding-right, padding-bottom, padding-left, display, flex-direction, row-gap, column-gap, justify-content, align-items, align-self, flex-grow, flex-shrink, flex-basis, grid-template-columns, grid-column, vertical-align, background, border-top, border-right, border-bottom, border-left, border-top-left-radius, border-top-right-radius, border-bottom-right-radius, border-bottom-left-radius, box-shadow, opacity, filter, transform, object-fit, object-position, mix-blend-mode, color, font-family, font-size, font-weight, font-style, font-variant-numeric, line-height, letter-spacing, text-align, text-transform, text-shadow, text-decoration, text-decoration-color, text-decoration-thickness, white-space, text-wrap, writing-mode.",
      "InvalidParams attribute_unknown: ops[0] set: attrs: a: There is no notes here. There are: tag, step, enter, locked, lang, dir, position, left, top, right, bottom, z-index, width, height, max-width, min-height, margin-top, margin-right, margin-bottom, margin-left, padding-top, padding-right, padding-bottom, padding-left, display, flex-direction, row-gap, column-gap, justify-content, align-items, align-self, flex-grow, flex-shrink, flex-basis, grid-template-columns, grid-column, vertical-align, background, border-top, border-right, border-bottom, border-left, border-top-left-radius, border-top-right-radius, border-bottom-right-radius, border-bottom-left-radius, box-shadow, opacity, filter, transform, object-fit, object-position, mix-blend-mode, color, font-family, font-size, font-weight, font-style, font-variant-numeric, line-height, letter-spacing, text-align, text-transform, text-shadow, text-decoration, text-decoration-color, text-decoration-thickness, white-space, text-wrap, writing-mode.",
      "InvalidParams attribute_value: ops[0] set: attrs: notes is 3, and takes HTML, such as <p>…</p>, or null.",
      "InvalidParams attribute_unknown: ops[0] set: attrs: color is a property of CSS. Send it in \`style\`.",
    ]
  `);
});

test("[DECK-8] a set of the theme is refused with an example of what each group takes", async () => {
  expect(
    await eachOf([
      [theme({ colors: "#ff0000" })],
      [theme({ fonts: 3 })],
      [theme({ kinds: "big" })],
      [theme({ kinds: { h1: "big" } })],
      [theme({ styles: "big" })],
      [theme({ styles: { huge: null } })],
      [theme({ looks: {} })],
      [theme({ layouts: { agenda: 3 } })],
      [theme({ layouts: { agenda: "" } })],
      [theme({ layouts: { agenda: "<section></section><section></section>" } })],
      [theme({ layouts: { agenda: '<section><div id="box"><p id="line">x</p></div></section>' } })],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams attribute_value: ops[0] set: attrs: colors: It is "#ff0000", and takes values by their names, such as {"accent":"#1a7fc2"}.",
      "InvalidParams attribute_value: ops[0] set: attrs: fonts: It is 3, and takes values by their names, such as {"accent":"Georgia, serif"}.",
      "InvalidParams attribute_value: ops[0] set: attrs: kinds: It is "big", and takes values by their names, such as {"h1":{"font-size":"96px"}}.",
      "InvalidParams attribute_value: ops[0] set: attrs: kinds: h1: It is "big", and takes values by their names, such as {"font-size":"96px"}.",
      "InvalidParams attribute_value: ops[0] set: attrs: styles: It is "big", and takes values by their names, such as {"caption":{"color":"var(--soft)"}}.",
      "InvalidParams style_unknown: ops[0] set: attrs: styles: The theme has no style "huge" to remove. There are: title, caption.",
      "InvalidParams attribute_unknown: ops[0] set: attrs: looks: There is no looks here. There are: colors, fonts, kinds, styles, layouts.",
      "InvalidParams attribute_value: ops[0] set: attrs: layouts: agenda: It is 3, and takes the HTML of one <section>, or null.",
      "InvalidParams op_form: ops[0] set: attrs: layouts: agenda: It has 0 slides. A layout is one <section>.",
      "InvalidParams op_form: ops[0] set: attrs: layouts: agenda: It has 2 slides. A layout is one <section>.",
      "InvalidParams op_form: ops[0] set: attrs: layouts: agenda: The element with the id "line" is in another with an id. Give an id only to the elements that are to be filled, and none of them in another.",
    ]
  `);
});

test("[DECK-54] a name that a layout does not have is refused with those it has", async () => {
  expect(
    await eachOf([
      [{ op: "insert", at: { deck: true }, side: "end", content: { slides: [{ layout: "title", words: { nope: "x", nah: "y" } }] } }],
      [{ op: "insert", at: { deck: true }, side: "end", content: { slides: [{ layout: "agenda" }] } }],
      [{ op: "insert", at: { deck: true }, side: "end", content: { slides: [{ layout: "title", id: "no good" }] } }],
      [{ op: "insert", at: { deck: true }, side: "end", content: { slides: [{ layout: "title", id: "s9" }, { layout: "title", id: "s9" }] } }],
      [{ op: "insert", at: { deck: true }, side: "end", content: { slides: [{ layout: "title", id: "s9", words: { title: "<p>a</p><marquee>b</marquee>" } }] } }],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams attribute_unknown: ops[0] insert: content.slides[0]: words: the layout title has no nope, nah. It has: title, subtitle.",
      "Conflict target_none: ops[0] insert: content.slides[0]: The deck has no layout "agenda". There are: title(title, subtitle) section(title, subtitle) title-body(title, body) two-columns(title, left, right) wide(title, main) numbers(title, first, first-is, second, second-is, third, third-is, fourth, fourth-is) big-number(number, label) picture-caption(picture, caption) quote(quote, by) closing(title, subtitle).",
      "InvalidParams attribute_value: ops[0] insert: content.slides[0]: <section>: id is "no good", and takes 1 to 128 letters, digits, _ and -.",
      "InvalidParams id_taken: ops[0] insert: content.slides[1]: <section id="s9">: something in the deck has or had this id. Give the slide another, or none.",
      "InvalidParams tag_unknown: ops[0] insert: content.slides[0]: words.title: line 1, column 9, <marquee>: A slide has no <marquee>. There are headings, <p>, lists, tables, <div> and its kin, <span> and its kin, <a>, <img>, <video>, <svg>, <shape>, <line>, <chart> and <frame>",
    ]
  `);
});

test("[DECK-34] HTML that brings nothing, or text where HTML goes, is refused", async () => {
  expect(
    await eachOf([
      [slides("<style>p { color: red }</style>")],
      [into("<style>p { color: red }</style>")],
      [{ op: "insert", at: { slide: "s2" }, side: "end", content: { text: "x" } }],
      [into('<p step="0">x</p>\n<p bgcolor="red">y</p>')],
      [into('<p id="q">x</p>'), into('<p id="q">y</p>')],
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams op_form: ops[0] insert: content.html: It has no slide. Put each slide in a <section>.",
      "InvalidParams op_form: ops[0] insert: content.html: It has no element. Send at least one, such as <p>…</p>.",
      "InvalidParams op_form: ops[0] insert: content: text goes beside quoted words. Send html: elements, or slides that are each a <section>.",
      "InvalidParams attribute_value: ops[0] insert: content.html: line 1, column 4, <p>: step is "0", and takes a whole number from 1 to 99
    line 2, column 4, <p>: There is no bgcolor here. Use background in style",
      "InvalidParams id_taken: ops[1] insert: content.html: line 1, column 4, <p id="q">: Another element has the id "q". Give this one another, or none",
    ]
  `);
});

test("[DECK-36] a replace keeps the kind of each element whose id it keeps", async () => {
  expect(await eachOf([[{ op: "replace", target: { element: "g" }, content: { html: '<p id="g">x</p>' }, force: true }]])).toMatchInlineSnapshot(`
    [
      "InvalidParams id_taken: ops[0] replace: content.html: The id "g" is that of a group, and here it is on a text. An element keeps its kind: leave the id out to make another.",
    ]
  `);
});
