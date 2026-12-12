import { readHtml } from "@agentpages/deck";
import { expect, test } from "vitest";
import { inputOf } from "./support/deck-html.js";

const inSlide = (style: string, inner: string): string => `<style>${style}</style><section>${inner}</section>`;

const many = (count: number, each: (at: number) => string): string => Array.from({ length: count }, (_, at) => each(at)).join("");

const variables = many(60, (at) => `--v${String(at + 1)}:var(--v${String(at)}) var(--v${String(at)});`);

/** HTML that asks for more work than it has letters. */
const HOSTILE: readonly [what: string, html: string][] = [
  ["elements in each other", inSlide("", "<div>".repeat(150_000))],
  ["many elements", inSlide("", "<p>x</p>".repeat(100_000))],
  ["more letters than are read", inSlide("", "x".repeat(1_000_001))],
  ["variables that double", `<style>:root{--v0:1px;${variables}}p{width:var(--v60)}</style><section><p>x</p></section>`],
  ["long selectors on deep elements", inSlide(many(4000, (at) => `${"div ".repeat(11)}.x${String(at)},`) + "p{color:red}", `${"<div>".repeat(50)}${'<p class="x1">x</p>'.repeat(2000)}`)],
  ["siblings before siblings", inSlide("p~p~p~p~b{color:red}", "<p>x</p>".repeat(15_000) + "<div><b>x</b></div><b>y</b>")],
  ["brackets in each other", inSlide(`p{width:${"calc(".repeat(50_000)}`, "<p>x</p>")],
  ["counting from the end", inSlide("p:nth-last-child(2n+1){color:red}", "<p>x</p>".repeat(15_000))],
];

test.for(HOSTILE)("[DECK-3] %s end in a refusal within two seconds", ([, html]) => {
  const start = performance.now();
  const read = readHtml(inputOf(html));
  const took = performance.now() - start;
  expect("faults" in read && read.faults.map(({ code }) => code)).toContain("limit");
  expect(took).toBeLessThan(2000);
});

test("[DECK-3] a number that is too large is refused with what may stand there", () => {
  const read = readHtml(inputOf(inSlide("p{width:99999999999px}", "<p>x</p>")));
  expect("faults" in read && read.faults.map(({ message }) => message)).toEqual(['line 1, column 10, p: width is "99999999999px", and takes px or %, such as 480px or 50%, fit-content or auto']);
});
