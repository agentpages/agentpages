import { type DeckOp, TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { type AgentDeck, newDeck, PILOT } from "./support/deck-tools.ts";
import { PAGE, resultOf } from "./support/store.ts";

/** The documents that an edit of a new deck writes. */
const writtenBy = async (...ops: DeckOp[]): Promise<string[]> => {
  const deck = await newDeck(PILOT);
  await deck.edit(...ops);
  return documentsAfter(deck, 1);
};

const documentsAfter = async ({ server }: AgentDeck, since: number): Promise<string[]> => {
  const result = await called(server, ["state_commits", { pageId: PAGE, scope: "page", since }]);
  const { commits } = resultOf(TOOL_SCHEMAS.state_commits.result, { kind: "result", result });
  return commits.flatMap(({ changes }) => changes.map(({ collection, id }) => `${collection}/${id}`));
};

test("[DECK-100] elements that are added write their slide and what they hold, and nothing that the slides share", async () => {
  expect(await writtenBy({ op: "insert", at: { slide: "s2" }, side: "end", content: { html: '<p id="y" class="caption">x</p>' } })).toMatchInlineSnapshot(`
    [
      "slides/s2",
      "words/y",
    ]
  `);
});

test("[DECK-105] notes that are set write the words of the slide alone", async () => {
  expect(await writtenBy({ op: "set", target: { slide: "s1" }, attrs: { notes: "<p>Fresh</p>" } })).toMatchInlineSnapshot(`
    [
      "words/s1",
    ]
  `);
});

test("[DECK-105] a slide written anew as it was writes nothing of it, and one section writes nothing that the slides share", async () => {
  expect(
    await writtenBy(
      { op: "replace", target: { slide: "s1" }, force: true, content: { html: '<section id="s1"><h1 id="a" class="title">Kestrel pilot</h1><p id="b" class="caption">Spring</p><aside>Welcome all.</aside></section>' } },
      { op: "set", target: { slide: "s2" }, style: { background: "#ffffff" } },
    ),
  ).toMatchInlineSnapshot(`
    [
      "slides/s2",
    ]
  `);
  expect(await writtenBy({ op: "replace", target: { slide: "s3" }, force: true, content: { html: '<section><h1 id="h" class="title">Later</h1></section>' } })).toMatchInlineSnapshot(`
    [
      "slides/s3",
      "words/h",
    ]
  `);
});
