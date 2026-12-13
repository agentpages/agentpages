import { DECK_GUIDES } from "@agentpages/deck";
import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { newDeck } from "./support/deck-tools.ts";
import { op, PAGE } from "./support/store.ts";

const examples = Object.entries(DECK_GUIDES).flatMap(([topic, guide]) => [...guide.matchAll(/```json\n(?<json>.+?)```/gsu)].map(({ groups }): [string, unknown] => [topic, JSON.parse(String(groups?.json))]));

test("[DECK-2] the guides have examples", () => {
  expect(examples).not.toHaveLength(0);
});

test.each(examples)("[DECK-2] [DECK-51] [DECK-53] a Store takes the example of the guide of %s in a new deck", async (_topic, ops) => {
  const { server } = await newDeck();

  await expect(called(server, ["deck_edit", { opId: op(2), pageId: PAGE, ops }])).resolves.toMatchObject({ seq: 1 });
});
