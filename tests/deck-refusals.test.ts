import type { DeckOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { newDeck, PILOT, slides } from "./support/deck-tools.ts";
import { op, PAGE } from "./support/store.ts";

const into = (html: string): DeckOp => ({ op: "insert", at: { slide: "s2" }, side: "end", content: { html } });

/** Something an agent may send, the code of its refusal, and what the message must say. */
type Row = [code: string, op: DeckOp, says: string[]];

const MODEL: Row[] = [
  ["target_none", { op: "move", target: { slide: "s9" }, to: { deck: true }, side: "end" }, ["move", "target", "s9", "s1, s2, s3"]],
  ["target_none", { op: "insert", at: { element: "zz" }, side: "after", content: { html: "<p>x</p>" } }, ["insert", "zz"]],
  ["target_none", { op: "set", target: { where: { kind: "video" } }, style: { opacity: "1" } }, ["target.where", "video"]],
  ["target_none", { op: "set", target: { where: { section: "q" } }, style: { opacity: "1" } }, ["section", "q"]],
  ["target_none", { op: "set", target: { deck: true }, attrs: { cover: "s9" } }, ["cover", "s9", "s1, s2, s3"]],
  ["kind_unknown", { op: "set", target: { where: { kind: "box" } }, style: { opacity: "1" } }, ["box", "group"]],
  ["id_taken", into('<p id="a">x</p>'), ["line 1, column", "a"]],
  ["id_taken", slides('<section id="s1"><p>x</p></section>'), ['<section id="s1">']],
  ["parent_cycle", { op: "move", target: { element: "g" }, to: { element: "e" }, side: "before" }, ["move", "g"]],
  ["parent_unfit", { op: "move", target: { element: "c" }, to: { element: "d" }, side: "end" }, ["move", "d"]],
  ["style_unknown", { op: "set", target: { element: "a" }, style: { padding: "4px" } }, ["style", "padding", "padding-top"]],
  ["style_unknown", { op: "set", target: { element: "a" }, style: { colour: "red" } }, ["style", "colour"]],
  ["style_unknown", { op: "set", target: { element: "a" }, attrs: { class: "huge" } }, ["attrs", "huge", "title, caption"]],
  ["style_unknown", { op: "set", target: { theme: true }, attrs: { styles: { huge: null } } }, ["styles", "huge", "title, caption"]],
  ["style_value", { op: "set", target: { element: "a" }, style: { color: "shiny" } }, ["style", "color", "shiny"]],
  ["attribute_unknown", { op: "set", target: { element: "a" }, attrs: { color: "#ff0000" } }, ["attrs", "color", "`style`"]],
  ["attribute_unknown", { op: "set", target: { element: "a" }, attrs: { zoom: "2" } }, ["attrs", "zoom"]],
  ["attribute_unknown", { op: "set", target: { theme: true }, attrs: { looks: {} } }, ["attrs", "looks"]],
  ["attribute_value", { op: "set", target: { deck: true }, attrs: { size: "1:1" } }, ["attrs", "size", "1:1", "16:9", "4:3"]],
  ["attribute_value", { op: "set", target: { theme: true }, attrs: { colors: "#ff0000" } }, ["colors", "#ff0000"]],
  ["attribute_value", { op: "set", target: { element: "a" }, attrs: { class: 3 } }, ["class", "3"]],
  ["op_form", { op: "set", target: { element: "a" } }, ["set", "style", "attrs"]],
  ["op_form", { op: "set", target: { deck: true }, style: { color: "#ff0000" } }, ["style", "deck"]],
  ["op_form", { op: "insert", at: { deck: true }, side: "before", content: { html: "<section></section>" } }, ["side", "start", "end"]],
  ["op_form", { op: "move", target: { slide: "s1" }, to: { element: "c" }, side: "after" }, ["move"]],
  ["op_form", { op: "move", target: { element: "c" }, to: { deck: true }, side: "end" }, ["move"]],
  ["op_form", { op: "delete", target: { slides: [] }, force: true }, ["slides is empty"]],
  ["no_change", { op: "set", target: { element: "a" }, attrs: { class: "title" } }, ["already"]],
];

/** The table of section 5.8: what is not there is a conflict, and what cannot be asked is not. */
const errorFor = (code: string): string => (code === "target_none" ? "Conflict" : "InvalidParams");

/** The code and the error with which a new deck refuses an op, and what the message should say and does not. */
const refusalOf = async ([, asked, says]: Row): Promise<unknown[]> => {
  const { error, message, code } = await (await newDeck(PILOT)).refused(asked);
  return [code, error, says.filter((part) => !message.includes(part))];
};

const titled = <T>(rows: T[]): [string, T][] => rows.map((row) => [JSON.stringify(row), row]);

test.each(titled(MODEL))("[DECK-8] refuses with a code, the field, what was received and what is allowed: %s", async (_title, row) => {
  const [code] = row;

  expect(await refusalOf(row)).toStrictEqual([code, errorFor(code), []]);
});

const HTML: [code: string, html: string, says: string[]][] = [
  ["tag_unknown", "<p>x</p><marquee>x</marquee>", ["line 1, column", "<marquee>"]],
  ["attribute_unknown", '<p bgcolor="red">x</p>', ["line 1, column 4", "bgcolor"]],
  ["attribute_value", '<p step="0">x</p>', ["line 1, column 4", 'step is "0"']],
  ["attribute_missing", '<img alt="">', ["line 1, column 1", "src"]],
  ["style_value", '<p style="color:shiny">x</p>', ["line 1, column", "shiny"]],
  ["token_none", '<p style="color:var(--none)">x</p>', ["line 1, column", "--none"]],
  ["file_none", '<img src="file:moon" alt="">', ["line 1, column", "file:moon"]],
  ["css_form", '<p style="color:red;}">x</p>', ["line 1, column", "color:red;}", "name: value"]],
  ["at_rule", "<style>@media print { p { color: red } }</style><p>x</p>", ["line 1, column", "@media", "plain rules"]],
  ["selector_unknown", "<style>p:hover { color: red }</style><p>x</p>", ["line 1, column", "p:hover", ":first-child"]],
  ["words_box", '<p style="padding:4px">a <b style="padding:4px">b</b></p>', ["line 1, column", "<b>"]],
  ["cell_box", '<table><tr><td><img src="file:dusk" alt=""></td></tr></table>', ["line 1, column", "<img>", "A cell holds words"]],
  ["place_unknown", '<div><p style="position:absolute;left:4px">x</p></div>', ["line 1, column", "<p>", "position: relative"]],
  ["drawing_form", "<svg><script></script></svg>", ["line 1, column", "<script>", "There are: svg"]],
  ["chart_form", '<chart>{"mark":"bar"}</chart>', ["line 1, column", "<chart>", "a line of JSON"]],
];

test.each(titled(HTML))("[DECK-8] refuses HTML with a code, and says where each fault is: %s", async (_title, [code, html, says]) => {
  expect(await refusalOf([code, into(html), says])).toStrictEqual([code, "InvalidParams", []]);
});

test("[DECK-8] refuses words that are in no slide, and says where they are", async () => {
  expect(await refusalOf(["text_loose", slides("words\n<section><p>x</p></section>"), ["line 1, column", '"words"', "<section>"]])).toStrictEqual(["text_loose", "InvalidParams", []]);
});

test("[DECK-8] names every fault of some HTML at once", async () => {
  const deck = await newDeck(PILOT);
  const { message } = await deck.refused(into('<p step="0">x</p>\n<p bgcolor="red">y</p>'));

  expect(message).toContain("line 1, column");
  expect(message).toContain("line 2, column");
});

test("[DECK-34] refuses slides where elements go, and elements where slides go", async () => {
  const deck = await newDeck(PILOT);
  const refusals = [await deck.refused(into("<section><p>x</p></section>")), await deck.refused(slides("<p>x</p>"))];

  expect(refusals.map(({ error }) => error)).toStrictEqual(["InvalidParams", "InvalidParams"]);
  expect(refusals.every(({ message }) => message.includes("<section>"))).toBe(true);
});

test("[DECK-7] [DECK-8] takes nothing away without the hash of what is there, and shows it", async () => {
  const deck = await newDeck(PILOT);
  const read = await deck.hashOf({ element: "c" });
  await deck.edit({ op: "set", target: { element: "c" }, style: { color: "#ff0000" } });
  const now = await deck.hashOf({ element: "c" });

  await expect(deck.refused({ op: "delete", target: { element: "c" } })).resolves.toMatchObject({ error: "InvalidParams", code: "guard_missing" });
  const { error, code, current = "", message } = await deck.refused({ op: "delete", target: { element: "c" }, ifHash: read });
  expect([error, code]).toStrictEqual(["Conflict", "guard_mismatch"]);
  expect(current).toContain("Six weeks");
  expect([read, now].filter((hash) => !message.includes(hash))).toStrictEqual([]);
  await deck.edit({ op: "delete", target: { element: "c" }, ifHash: now });
});

test("[DECK-7] a hash covers the words of an element", async () => {
  const deck = await newDeck(PILOT);
  const before = await deck.hashOf({ slide: "s2" });
  await deck.edit({ op: "replace", target: { element: "e" }, force: true, content: { html: "<p>three</p>" } });

  await expect(deck.refused({ op: "delete", target: { slide: "s2" }, ifHash: before })).resolves.toMatchObject({ code: "guard_mismatch" });
});

const LATER: [name: string, op: object, instead: string][] = [
  ["restore", { op: "restore", target: { slide: "s1" } }, "state_history"],
  ["notes", { op: "replace", target: { slide: "s1", notes: true }, content: { html: "x" } }, "attrs of the slide"],
  ["markdown", { op: "insert", at: { slide: "s1" }, side: "end", content: { markdown: "x" } }, "send html"],
];

test.each(titled(LATER))("[DECK-46] refuses what is not in this version by name, with what to do instead: %s", async (_title, [name, asked, instead]) => {
  const deck = await newDeck(PILOT);
  const { error, message } = await deck.refused(asked);

  expect(error).toBe("InvalidParams");
  expect(message).toContain(`"${name}" is not in this version`);
  expect(message).toContain(instead);
});

test.each([
  ["layout", "pages_render"],
  ["at", "state_history"],
])("[DECK-46] refuses the view %s by name, with what to do instead", async (kind, instead) => {
  const { server } = await newDeck(PILOT);
  const refusal = await called(server, ["deck_read", { pageId: PAGE, view: { kind, id: "s1", seq: 1 } }]);

  expect(refusal).toMatchObject({ error: "InvalidParams" });
  expect(JSON.stringify(refusal)).toContain(instead);
});

test("[DECK-45] names a field that is not there, and those that are", async () => {
  const deck = await newDeck(PILOT);
  const { error, message } = await deck.refused({ op: "copy", target: { slide: "s1" }, to: { slide: "s1" }, side: "after", times: 2 });

  expect(error).toBe("InvalidParams");
  expect(message).toContain("times");
});

test("[DECK-33] says what to call instead for a page that is no deck", async () => {
  const { server } = await newDeck();
  await called(server, ["pages_publish", { opId: op(2), pageId: op(50), baseVersion: 0, title: "Page", content: { kind: "html", html: "<p>x</p>" } }]);
  const answers = [await called(server, ["deck_read", { pageId: op(50), view: { kind: "outline" } }]), await called(server, ["deck_edit", { pageId: op(50), opId: op(3), ops: [slides("<section></section>")] }])];

  for (const answer of answers) {
    expect(answer).toMatchObject({ error: "InvalidParams" });
    expect(JSON.stringify(answer)).toContain("pages_publish");
  }
});

test("[DECK-8] refuses as limit a deck of more than 500 slides, or a theme of more than 200 styles", async () => {
  const deck = await newDeck();
  const styles = Object.fromEntries(Array.from({ length: 201 }, (_each, at) => [`style${String(at)}`, { color: "#ff0000" }]));

  await expect(deck.refused(slides("<section></section>".repeat(501)))).resolves.toMatchObject({ error: "LimitExceeded", code: "limit" });
  await expect(deck.refused({ op: "set", target: { theme: true }, attrs: { styles } })).resolves.toMatchObject({ error: "LimitExceeded", code: "limit" });
});

test("[DECK-8] refuses as limit a slide that would hold too much", async () => {
  const deck = await newDeck(PILOT);
  const many = into("<p>x</p>".repeat(400));

  await expect(deck.refused(many, many)).resolves.toMatchObject({ error: "LimitExceeded", code: "limit", opIndex: 1 });
});
