import { cpuUsage } from "node:process";
import { expect, test } from "vitest";
import { refused } from "./support/deck-html.js";

const inSlide = (style: string, inner: string): string => `<style>${style}</style><section>${inner}</section>`;

const many = (count: number, each: (at: number) => string): string => Array.from({ length: count }, (_, at) => each(at)).join("");

const variables = many(60, (at) => `--v${String(at + 1)}:var(--v${String(at)}) var(--v${String(at)});`);

const LIMITS: readonly [what: string, html: string, limit: string][] = [
  ["elements in each other", inSlide("", "<div>".repeat(150_000)), "Elements are in each other more than 64 deep"],
  ["many elements", inSlide("", "<p>x</p>".repeat(100_000)), "There are more than 10000 elements"],
  ["a million letters", inSlide("", "x".repeat(1_000_001)), "1000000 letters"],
  ["variables that double", `<style>:root{--v0:1px;${variables}}p{width:var(--v60)}</style><section><p>x</p></section>`, "A variable stands for more than 1000 values"],
  ["rules for every element", inSlide("p{color:red}".repeat(30_000), "<p>x</p>".repeat(2000)), "This takes too long to read"],
  ["variables on every element", inSlide(`p{${many(490, (at) => `--v${String(at)}:var(--v${String(at + 1)},1px);`)}width:var(--v0)}`, "<p>x</p>".repeat(9000)), "This takes too long to read"],
  ["brackets in each other", inSlide(`p{width:${"calc(".repeat(50_000)}`, "<p>x</p>"), "brackets"],
];

/** HTML that asks for more work than it has letters. */
const WORDY: readonly [what: string, html: string][] = [
  ["selectors that may fit deep elements", inSlide(`${many(4000, (at) => `${"div ".repeat(11)}.x${String(at)},`)}p{color:red}`, `${"<div>".repeat(50)}${'<p class="x1">x</p>'.repeat(2000)}`)],
  ["siblings before siblings", inSlide("p~p~p~p~b{color:red}", `${"<p>x</p>".repeat(9_000)}<div><b>x</b></div><b>y</b>`)],
  ["counting from the end", inSlide("p:nth-last-child(2n+1){color:red}", "<p>x</p>".repeat(9_000))],
  ["classes by the thousand", inSlide(many(20_000, (at) => `.c${String(at)}{color:red}`), `<p class="${many(20_000, (at) => `c${String(at)} `)}">x</p>`.repeat(2))],
  ["a fault on every element", inSlide("", '<p onclick="x()">x</p>\n'.repeat(9_000))],
];

const SECONDS = 5;

/** Seconds of work, whatever else the machine does. */
const timed = (html: string): { messages: string[]; seconds: number } => {
  const start = cpuUsage();
  const messages = refused(html);
  const { user, system } = cpuUsage(start);
  return { messages, seconds: (user + system) / 1_000_000 };
};

test.for(LIMITS)("[DECK-3] %s are more than is read, and the refusal says so", ([, html, limit]) => {
  const { messages, seconds } = timed(html);
  expect(messages.at(-1)).toContain(limit);
  expect(seconds).toBeLessThan(SECONDS);
});

test.for(WORDY)("[DECK-3] %s take no longer than their number", ([, html]) => {
  expect(timed(html).seconds).toBeLessThan(SECONDS);
});

test("[DECK-3] of thousands of faults the first hundred come back, and how many more there are", () => {
  const messages = refused(inSlide("", many(150, (at) => `<p id="a${String(at)}" onclick="x()">x</p>`)));
  expect(messages).toHaveLength(101);
  expect(messages.at(-1)).toContain("There are 50 faults more. Mend these first");
});

test("[DECK-3] a number that is too large is refused with what may stand there", () => {
  expect(refused(inSlide("p{width:99999999999px}", "<p>x</p>"))).toEqual(['line 1, column 10, p: width is "99999999999px", and takes px or %, such as 480px or 50%, fit-content or auto']);
});
