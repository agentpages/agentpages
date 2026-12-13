import { expect, test } from "vitest";
import { refused } from "./support/deck-html.js";
import { stepsOf } from "./support/steps.js";
import { decks } from "./support/trial-decks.js";

const inSlide = (style: string, inner: string): string => `<style>${style}</style><section>${inner}</section>`;

const many = (count: number, each: (at: number) => string): string => Array.from({ length: count }, (_, at) => each(at)).join("");

const variables = many(60, (at) => `--v${String(at + 1)}:var(--v${String(at)}) var(--v${String(at)});`);

const LIMITS: readonly [what: string, html: string, limit: string][] = [
  ["elements in each other", inSlide("", "<div>".repeat(30_000)), "Elements are in each other more than 24 deep"],
  ["many elements", inSlide("", "<p>x</p>".repeat(20_000)), "There are more than 2000 elements"],
  ["many letters", inSlide("", "x".repeat(200_001)), "200000 letters"],
  ["variables that double", `<style>:root{--v0:1px;${variables}}p{width:var(--v60)}</style><section><p>x</p></section>`, "A variable stands for more than 1000 values"],
  ["brackets in each other", inSlide(`p{width:${"calc(".repeat(10_000)}`, "<p>x</p>"), "brackets"],
  ["elements that each have a look", inSlide("p{padding:1em 2em;font:700 2em/1 x}", '<p style="margin:1px">x</p>'.repeat(1900)), "most of it for its elements. Send fewer slides at once"],
  ["rules by the thousand", inSlide("p{color:red}".repeat(12_000), "<p>x</p>".repeat(1000)), "most of it for its CSS. Write fewer rules and shorter values"],
  ["rules for every element", inSlide("p{color:red}".repeat(3000), "<p>x</p>".repeat(1000)), "most of it for trying its rules on its elements. Write fewer and shorter selectors, such as one class, and no ~"],
  ["values on every element", inSlide(`p{background:${many(900, (at) => `linear-gradient(red ${String(at)}%,blue),`)}red}`, "<p>x</p>".repeat(500)), "most of it for the values that its rules give its elements. Set fewer properties by rules that reach many elements"],
  ["variables on every element", `<style>:root{${many(490, (at) => `--v${String(at)}:1px;`)}}p{--w:1px}</style><section>${"<p>x</p>".repeat(1500)}</section>`, "most of it for its variables. Set them once, on :root, and none by others"],
  ["classes by the hundred", inSlide(many(300, (at) => `.c${String(at)}{left:0}`), `<p class="${many(300, (at) => `c${String(at)} `)}">x</p>`.repeat(60)), "most of it for its classes. Give an element the few that rules are for"],
];

const inAll = "x".repeat(200_000 - inSlide("", "").length);

/** HTML as large as is read, and the same with one more of what it has. */
const EDGES: readonly [what: string, most: string, more: string][] = [
  ["24 elements in each other", inSlide("", "<div>".repeat(23)), inSlide("", "<div>".repeat(24))],
  ["2,000 elements", "<section></section>".repeat(2000), "<section></section>".repeat(2001)],
  ["200,000 letters", inSlide("", inAll), inSlide("", `${inAll}x`)],
];

/** HTML that asks for more work than it has letters. */
const WORDY: readonly [what: string, html: string][] = [
  ["selectors that may fit deep elements", inSlide(`${many(1500, (at) => `${"div ".repeat(11)}.x${String(at)},`)}p{color:red}`, `${"<div>".repeat(20)}${'<p class="x1">x</p>'.repeat(1900)}`)],
  ["siblings before siblings", inSlide("p~p~p~p~b{color:red}", `${"<p>x</p>".repeat(1900)}<div><b>x</b></div><b>y</b>`)],
  ["counting from the end", inSlide("p:nth-last-child(2n+1){color:red}", "<p>x</p>".repeat(1900))],
  ["classes by the thousand", inSlide(many(6000, (at) => `.c${String(at)}{color:red}`), `<p class="${many(6000, (at) => `c${String(at)} `)}">x</p>`.repeat(2))],
  ["elements pinned to the slide from deep in it", inSlide("p{position:absolute;left:1px}", `${"<div>".repeat(20)}${"<p>x</p>".repeat(1900)}`)],
  ["rules that all say the same", inSlide("a{b:c}".repeat(16_000), "")],
];

/** What the HTML that takes the most steps takes, and a tenth more. */
const MOST_STEPS = 5_900_000;

test.for(LIMITS)("[DECK-3] %s are more than is read, and the refusal says so", ([, html, limit]) => {
  let messages: string[] = [];
  const steps = stepsOf(() => { messages = refused(html); });
  expect(messages.at(-1)).toContain(limit);
  expect(steps).toBeLessThan(MOST_STEPS);
});

test.for(EDGES)("[DECK-3] %s are read, and one more is not", ([, most, more]) => {
  expect([refused(most), refused(more).length]).toEqual([[], 1]);
});

test.for(WORDY)("[DECK-3] %s take no more steps than is allowed", ([, html]) => {
  expect(stepsOf(() => { refused(html); })).toBeLessThan(MOST_STEPS);
});

test("[DECK-3] of thousands of faults the first hundred come back, and that there are more", () => {
  const messages = refused(inSlide("", many(1500, (at) => `<p id="a${String(at)}" onclick="x()">x</p>`)));
  expect(messages).toHaveLength(101);
  expect(messages.at(-1)).toContain("There are more than these 100 faults. Mend them first");
});

test("[DECK-3] a hundred faults are all there are", () => {
  expect(refused(inSlide("", many(100, (at) => `<p id="a${String(at)}" onclick="x()">x</p>`)))).toHaveLength(100);
});

test.for(decks)("[DECK-3] seven times the slides of the deck %s are no more than is read", ([, html]) => {
  const at = html.indexOf("<section");
  const messages = refused(html.slice(0, at) + html.slice(at).replaceAll(/ (?:id|from|to)="[^"]*"/gu, "").repeat(7));
  expect(messages.filter((message) => message.includes("too much work"))).toEqual([]);
});

test("[DECK-3] a number that is too large is refused with what may stand there", () => {
  expect(refused(inSlide("p{width:99999999999px}", "<p>x</p>"))).toEqual(['line 1, column 10, p: width is "99999999999px", and takes px or %, such as 480px or 50%, fit-content or auto']);
});
