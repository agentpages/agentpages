import { expect, test } from "vitest";
import { DECKS, asking } from "./support/deck-live.ts";
import { kept, refusalOf } from "./support/prose-live.ts";

const setLayouts = (set: Record<string, string>): unknown => refusalOf(DECKS.model.edit({ ...kept(), of: DECKS }, asking([{ op: "set", root: "layouts", set }])));

test("[DECK-51] a layout is one section of HTML by a name of the theme", () => {
  expect([setLayouts({ "a b": "<section></section>" }), setLayouts({ title: "<p>x</p>" }), setLayouts({ title: "<section><p>x</p></section>" })]).toStrictEqual([
    { error: "InvalidParams", code: "attribute_unknown", message: "There is no a b here. There are: names of 1 to 64 letters, digits, _ and -." },
    { error: "InvalidParams", code: "attribute_value", message: 'title is "<p>x</p>", and takes one <section> as HTML, of at most 20,000 characters.' },
    "done",
  ]);
});
