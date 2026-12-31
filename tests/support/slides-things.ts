import type { NewThing } from "@agentpages/deck";
import * as Y from "yjs";
import { slideEdit } from "./slides.ts";
import { type ViewedDeck, viewDeck, type Viewing } from "./slides-view.ts";

interface ViewedThings {
  deck: ViewedDeck;
  /** Edits the slide, and lets the view show it. */
  change: (...ops: Parameters<typeof slideEdit>[1]["ops"]) => Promise<void>;
}

/** Opens a view of one slide with things on it as an agent wrote them, which need not be what HTML may say. */
export const viewThings = async (things: NewThing[], viewing: Viewing = {}): Promise<ViewedThings> => {
  const deck = await viewDeck({ html: "<section></section>", outline: [{ id: "new", kind: "slide" }], ...viewing });
  const yjs = new Y.Doc();
  const change: ViewedThings["change"] = async (...ops) => {
    await deck.commit(slideEdit("new", { yjs, ops }));
    await deck.pass();
  };
  await change({ op: "insert", root: "elements", things, at: { side: "end" } });
  return { deck, change };
};
