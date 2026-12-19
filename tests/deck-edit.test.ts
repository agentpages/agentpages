import { thingOf } from "@agentpages/deck";
import { expect, test } from "vitest";
import { slideWith } from "./support/deck-live.ts";
import { agentDoes, readingOf, thing } from "./support/things-live.ts";

test("[DECK-22] a slide and its elements name styles by id, and have a look and attributes of their own", () => {
  const slide = slideWith(thing("a", { set: { "class/s2": true, "class/s1": true, step: 2 } }));
  agentDoes(slide, { op: "set", root: "slide", set: { "class/s3": true, background: "#ffffff", transition: "fade" } });

  expect(readingOf(slide).slide).toMatchObject({ classes: ["s3"], style: { background: "#ffffff" }, attributes: { transition: "fade" }, elements: [{ classes: ["s1", "s2"], style: {}, attributes: { step: 2 } }] });
});

test("[DECK-70] an element is inserted again as it was, with all that it holds", () => {
  const slide = slideWith(thing("g", { kind: "group", set: { left: "1px", "class/aa": true, locked: true }, holds: [{ id: "b", kind: "text", set: { tag: "p" } }] }));
  const { elements } = readingOf(slide).slide;
  const copy = slideWith(...elements.map(thingOf));

  expect(elements[0]?.classes).toStrictEqual(["aa"]);
  expect(readingOf(copy).slide).toStrictEqual(readingOf(slide).slide);
});

test("[THING-13] the hash of a slide is of its own properties and of all that is on it, in order", () => {
  const slide = slideWith(thing("a"), thing("g", { kind: "group", holds: [thing("b", { set: { top: "1px" } }), thing("c")] }));
  const ops = [
    { op: "move", root: "elements", ids: ["c"], at: { side: "start", in: "g" } },
    { op: "set", root: "slide", set: { lang: "en" } },
    { op: "set", root: "elements", id: "a", set: { top: "1px" } },
  ];
  const hashes = ops.map((op) => {
    const { hash } = readingOf(slide);
    agentDoes(slide, op);
    return hash;
  });

  expect(new Set([...hashes, readingOf(slide).hash]).size).toBe(4);
});
