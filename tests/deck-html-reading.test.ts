import { expect, test } from "vitest";
import { accepted, NO_THEME, refused, refusedWithCodes } from "./support/deck-html.js";

const PICTURE = '<section><img src="file:moon" alt=""></section>';

test("[DECK-3] a file that the page does not have is refused with the first thirty it has, or with what to do when it has none", () => {
  const files = new Set(Array.from({ length: 31 }, (_, at) => `f${String(at)}`));

  expect(refused(PICTURE, { files: new Set() })).toStrictEqual(['line 1, column 15, <img>: src is "file:moon", which is no file of the page. The page has no files: put the picture there first']);
  expect(refused(PICTURE, { files })).toStrictEqual([`line 1, column 15, <img>: src is "file:moon", which is no file of the page. There are: ${[...files].slice(0, 30).map((id) => `file:${id}`).join(", ")}`]);
});

const inSlide = (style: string, inner: string): string => `<style>${style}</style><section>${inner}</section>`;

test("[DECK-3] a variable that is not set is refused with the first thirty that are", () => {
  const names = Array.from({ length: 31 }, (_, at) => `--v${String(at)}`);
  const html = inSlide(`:root{${names.map((name) => `${name}:#ff0000;`).join("")}}p{color:var(--ink)}`, "<p>x</p>");

  expect(refused(html)).toStrictEqual([expect.stringMatching(new RegExp(`color: var\\(--ink\\) is not set: there are ${names.slice(0, 30).join(", ")}$`, "u"))]);
});

test("[DECK-3] a variable counts the values in its functions", () => {
  const half = `f(${"1px ".repeat(600)})`;

  expect(refused(inSlide(`:root{--a:${half} ${half}}`, "<p>x</p>")).at(-1)).toContain("A variable stands for more than 1000 values");
});

test("[DECK-21] a colour of the theme stays a colour of the theme, and a font of it is a font only where a font goes", () => {
  const theme = { ...NO_THEME, colors: { ink: "#112233" }, fonts: { body: '"Inter"' } };
  const styleOf = (html: string): unknown => accepted(html, { theme }).slides[0]?.slide.elements[0]?.style;

  expect(styleOf(inSlide("p{color:var(--ink);font-family:var(--body)}", "<p>x</p>"))).toStrictEqual({ color: "var(--ink)", "font-family": "var(--body)" });
  expect(refused(inSlide("p{color:var(--body)}", "<p>x</p>"), { theme })).toStrictEqual([expect.stringContaining('p: color is "var(--body)", and takes a hex colour')]);
});

test("[DECK-34] elements sent beside a slide hold no slide", () => {
  expect(refused("<p>x</p><section><p>y</p></section>", { as: "elements" })).toStrictEqual([
    "line 1, column 9, <section>: <section> is a slide, and these go on one. Send what is in it, or put it beside a slide or in the deck",
  ]);
});

test("[DECK-34] elements sent beside a slide stand in one, as rules for what is in a slide see them", () => {
  expect(accepted("<style>section > p{color:#ff0000}</style><p>x</p>", { as: "elements" }).slides[0]?.slide.elements[0]?.style).toStrictEqual({ color: "#ff0000" });
});

test("[DECK-8] the HTML is read up to a hundred faults, and the last fault says why no more were read", () => {
  const faults = refusedWithCodes(`<section>${"<p step=x>y</p>".repeat(101)}</section>`);

  expect([faults.length, faults.at(-1)]).toStrictEqual([101, "limit line 1, column 1513, the HTML: There are more than these 100 faults. Mend them first"]);
});

test("[DECK-8] CSS with too many brackets in each other is not read", () => {
  expect(refusedWithCodes(`<style>p{color:${"f(".repeat(25)}}</style><section><p>x</p></section>`)).toStrictEqual([
    "limit line 1, column 8, the HTML: The CSS has too many brackets in each other. Close each one",
  ]);
});

test("[DECK-4] an item outside a list is words in a list of its own", () => {
  expect(accepted("<section><li>a</li></section>").slides[0]?.slide.elements[0]).toMatchObject({ kind: "text", attributes: { tag: "ul" } });
});
