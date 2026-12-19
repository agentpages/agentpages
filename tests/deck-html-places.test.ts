import { lookOfSlide, placesOf, type SlideElement, type Style } from "@agentpages/deck";
import { expect, test } from "vitest";
import { NO_THEME } from "./support/deck-html.js";

const element = (style: Style, ...children: SlideElement[]): SlideElement => ({ id: "e", kind: "group", classes: [], style, attributes: {}, children });

const shape = (style: Style, ...children: SlideElement[]): SlideElement => ({ ...element(style, ...children), kind: "shape", attributes: { shape: "rect" } });

/** Whether what flows after something painted late is placed, beside an element with some look. */
const isLifted = (look: Style): boolean => placesOf(NO_THEME, [element({ opacity: "0.5" }), element({}), element(look)])[1]?.position === "relative";

const SPREADING: [look: Style, spreads: boolean][] = [
  [{ position: "absolute" }, true],
  [{ transform: "rotate(1deg)" }, true],
  [{ transform: "none" }, false],
  [{ filter: "blur(1px)" }, true],
  [{ filter: "none" }, false],
  [{ "box-shadow": "0px 0px 1px #000000" }, true],
  [{ "box-shadow": "none" }, false],
  [{ height: "10px" }, true],
  [{ height: "auto" }, false],
  [{ left: "1px" }, true],
  [{ bottom: "1px" }, true],
  [{ left: "auto", top: "auto", right: "auto", bottom: "auto" }, false],
  [{ "margin-top": "-1px" }, true],
  [{ "margin-left": "-1px" }, true],
  [{ "margin-top": "1px" }, false],
  [{}, false],
];

test.for(SPREADING)("[DECK-6] what flows after something painted late is placed when anything may lie over another: %j %s", ([look, spreads]) => {
  expect(isLifted(look)).toBe(spreads);
});

const PAINTED_LATE: [look: Style, isLate: boolean][] = [
  [{ opacity: "0.5" }, true],
  [{ opacity: "1" }, false],
  [{ filter: "blur(1px)" }, true],
  [{ filter: "none" }, false],
  [{ transform: "none" }, false],
];

test.for(PAINTED_LATE)("[DECK-6] what is painted over what flows raises what comes after it: %j %s", ([look, isLate]) => {
  expect(placesOf(NO_THEME, [element(look), element({}), element({ height: "10px" })])[1]?.position === "relative").toBe(isLate);
});

test("[DECK-6] what is pinned at the back goes under what flows, unless something has a level that is not auto", () => {
  const pinned = element({ position: "absolute" });

  expect([placesOf(NO_THEME, [pinned, element({ "z-index": "auto" })]), placesOf(NO_THEME, [pinned, element({ "z-index": "1" })])]).toStrictEqual([
    [{ "z-index": "-1" }, { position: "relative" }],
    [{}, { position: "relative" }],
  ]);
});

test("[DECK-6] groups and shapes that hold something pinned are placed unless they already contain it with a filter", () => {
  const pinned = element({ position: "absolute" });

  expect([element({}, pinned), shape({}, pinned), element({ filter: "blur(1px)" }, pinned)].map((one) => placesOf(NO_THEME, [one]))).toStrictEqual([[{ position: "relative" }], [{ position: "relative" }], [{}]]);
});

test("[DECK-6] a slide has the look of its kind in the theme", () => {
  expect(lookOfSlide({ ...NO_THEME, kinds: { slide: { color: "#ff0000" } } }, { classes: [], style: {}, attributes: {}, elements: [] })).toMatchObject({ color: "#ff0000" });
});
