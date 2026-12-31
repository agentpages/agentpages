import type { NewThing } from "@agentpages/deck";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { slideEdit } from "../support/slides.ts";
import { editDeck, shownOver } from "../support/slides-edit.ts";
import { press } from "../support/slides-view.ts";

const pinned = (id: string, left: number): NewThing => ({ id, kind: "shape", set: { position: "absolute", left: `${String(left)}px`, top: "200px", width: "300px", height: "200px" } });

test("[DECK-68] what someone else puts into a selected group meanwhile stays selected, and the group does not", async () => {
  const [deck, yjs] = [await editDeck("<section></section>"), new Y.Doc()];
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "insert", root: "elements", things: [{ id: "g", kind: "group", set: { position: "absolute", left: "0px", top: "0px" }, holds: [pinned("a", 200)] }, pinned("x", 800)], at: { side: "end" } }] }));
  await deck.pass();
  press("a", { ctrlKey: true });
  const both = shownOver(deck, "outline");
  await deck.commit(slideEdit("s1", { yjs, ops: [{ op: "move", root: "elements", ids: ["x"], at: { side: "end", in: "g" } }] }));
  await deck.pass();

  expect([both, shownOver(deck, "outline")]).toStrictEqual([["100 100 150 100 0", "400 100 150 100 0"], ["400 100 150 100 0"]]);
});
