import type { DeckOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { newDeck, PILOT, writtenBy } from "./support/deck-tools.ts";

const writtenInPilot = async (...ops: DeckOp[]): Promise<string[]> => writtenBy(await newDeck(PILOT), ...ops);

test("[DECK-100] elements that are added write their slide and what they hold, and nothing that the slides share", async () => {
  expect(await writtenInPilot({ op: "insert", at: { slide: "s2" }, side: "end", content: { html: '<p id="y" class="caption">x</p>' } })).toMatchInlineSnapshot(`
    [
      "slides/s2",
      "words/y",
    ]
  `);
});

test("[DECK-105] notes that are set write the words of the slide alone", async () => {
  expect(await writtenInPilot({ op: "set", target: { slide: "s1" }, attrs: { notes: "<p>Fresh</p>" } })).toMatchInlineSnapshot(`
    [
      "words/s1",
    ]
  `);
});

test("[DECK-105] a slide written anew as it was writes nothing of it, and one section writes nothing that the slides share", async () => {
  expect(
    await writtenInPilot(
      { op: "replace", target: { slide: "s1" }, force: true, content: { html: '<section id="s1"><h1 id="a" class="title">Kestrel pilot</h1><p id="b" class="caption">Spring</p><aside>Welcome all.</aside></section>' } },
      { op: "set", target: { slide: "s2" }, style: { background: "#ffffff" } },
    ),
  ).toMatchInlineSnapshot(`
    [
      "slides/s2",
    ]
  `);
  expect(await writtenInPilot({ op: "replace", target: { slide: "s3" }, force: true, content: { html: '<section><h1 id="h" class="title">Later</h1></section>' } })).toMatchInlineSnapshot(`
    [
      "slides/s3",
      "words/h",
    ]
  `);
});
