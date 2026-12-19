import { expect, test } from "vitest";
import { type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const TWO = {
  html: "<section><h1>One</h1></section><section></section>",
  outline: [
    { id: "s1", kind: "slide" },
    { id: "a", kind: "section", set: { title: "Why" }, holds: [{ id: "s2", kind: "slide" }] },
  ],
};

const ownWords = (element: Element): string[] => [...element.childNodes].flatMap((node) => (node instanceof Text && node.data !== "" ? [node.data] : []));

const within = (element: Element, depth = 0): string[] => [
  [`${"  ".repeat(depth)}${element.localName}`, ...[...element.attributes].map(({ name, value }) => `${name}="${value}"`), ...ownWords(element)].join(" "),
  ...[...element.children].flatMap((child) => within(child, depth + 1)),
];

/** Every element of a part of the view, a line each, with what a browser and a screen reader are told of it. */
const partOf = ({ element }: ViewedDeck, selector: string): string => [...element.querySelectorAll(selector)].flatMap((one) => within(one)).join("\n");

test("[SLIDE-28] the strip is a list of buttons, whose small slides are no more than pictures", async () => {
  const deck = await viewDeck(TWO);

  expect(partOf(deck, ".strip")).toMatchInlineSnapshot(`
    "nav aria-label="Slides" class="strip"
      ol
        li data-slide="s1"
          button type="button" aria-label="Slide 1 of 2: One" tabindex="0" aria-current="true"
            span class="number" 1
            span class="thumb" inert=""
              div class="slide" style="--scale: 0.1;"
        li class="section" data-section="a"
          h2 Why
        li data-slide="s2"
          button type="button" aria-label="Slide 2 of 2" tabindex="-1"
            span class="number" 2
            span class="thumb" inert=""
              div class="slide" style="--scale: 0.1;""
  `);
  expect(deck.element.querySelector<HTMLElement>(".strip")?.inert).toBe(false);
});

test("[SLIDE-28] the slide, the buttons and the messages have names and roles", async () => {
  const deck = await viewDeck(TWO);

  expect(partOf(deck, ".stage")).toMatchInlineSnapshot(`
    "div class="stage"
      div class="box" role="group" aria-roledescription="slide" tabindex="-1" aria-label="Slide 1 of 2: One"
        div class="slide" style="--scale: 0.5;"
      p class="note" hidden="" No slides yet. Ask your agent to write some."
  `);
  expect(partOf(deck, ".bar")).toMatchInlineSnapshot(`
    "div class="bar" role="group" aria-label="Show"
      button type="button" class="back" title="Previous slide" aria-label="Previous slide" disabled=""
        svg viewBox="0 0 20 20" aria-hidden="true"
          path d="M12.5 4.5 7 10l5.5 5.5"
      span class="count" aria-hidden="true" 1 / 2
      button type="button" class="next" title="Next slide" aria-label="Next slide"
        svg viewBox="0 0 20 20" aria-hidden="true"
          path d="M7.5 4.5 13 10l-5.5 5.5"
      button type="button" class="present" title="Present (F)" aria-label="Present (F)" Present
        svg viewBox="0 0 20 20" aria-hidden="true"
          path d="M6 4v12l10-6z"
      button type="button" class="leave" title="Leave the show (Esc)" aria-label="Leave the show (Esc)"
        svg viewBox="0 0 20 20" aria-hidden="true"
          path d="M5 5l10 10M15 5 5 15"
      details class="downloads"
        summary Download
        div role="group" aria-label="Download"
          button type="button" PDF
          button type="button" PDF with notes
          button type="button" PNG
          button type="button" PowerPoint"
  `);
  expect(partOf(deck, ".said, .status")).toMatchInlineSnapshot(`
    "p class="said" aria-live="polite"
    p role="status" class="status""
  `);
  expect([deck.element.firstElementChild, deck.element.querySelector(".screen")].map((one) => [one?.className, one?.getAttribute("style")])).toStrictEqual([["deck", null], ["screen", "--slide-width: 1920; --slide-height: 1080;"]]);
});
