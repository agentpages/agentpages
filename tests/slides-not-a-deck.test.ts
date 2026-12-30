import { DECK, SLIDE, SLIDES, WORDS } from "@agentpages/protocol";
import { slidesType } from "@agentpages/slides";
import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { newDeck } from "./support/deck-tools.ts";
import { HTML, op } from "./support/store.ts";

const ALL = { [DECK]: { live: DECK }, [SLIDES]: { live: SLIDE }, [WORDS]: { live: WORDS } };

/** What `deck_read` answers on a page of a type that has some of the collections of a deck. */
const readOfType = async (collections: Record<string, { live: string }>): Promise<unknown> => {
  const { server } = await newDeck();
  await called(server, ["types_publish", { ...slidesType(HTML), typeId: "part", collections, opId: op(2), baseVersion: 0 }]);
  await called(server, ["pages_publish", { opId: op(3), pageId: op(50), baseVersion: 0, title: "Page", content: { kind: "type", typeId: "part" } }]);
  return called(server, ["deck_read", { pageId: op(50), view: { kind: "outline" } }]);
};

const without = (name: string): Record<string, { live: string }> => Object.fromEntries(Object.entries(ALL).filter(([key]) => key !== name));

test.each([SLIDES, WORDS])("[DECK-33] a page of a type with a deck and no %s is no deck, and is read and changed with the tools of a deck", async (name) => {
  await expect(readOfType(without(name))).resolves.toMatchObject({
    error: "InvalidParams",
    message: "pageId: this page is of the type part, which is no deck. Read it with deck_read and change it with deck_edit.",
  });
});

test("[DECK-33] a page of a type with slides and words and no deck is no deck, and is read and changed with state_list and state_commit", async () => {
  await expect(readOfType(without(DECK))).resolves.toMatchObject({
    error: "InvalidParams",
    message: "pageId: this page is of the type part, which is no deck. Read it with state_list and change it with state_commit.",
  });
});
