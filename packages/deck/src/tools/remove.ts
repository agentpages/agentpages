import type { DeckOp, DeckThings } from "@agentpages/protocol";
import { OUTLINE } from "../deck/outline.js";
import { mustBeRead } from "./guard.js";
import { removeSection } from "./sections.js";
import { elementsIn } from "./snapshot.js";
import { type Bench, namedIn } from "./targets.js";
import { takeOff } from "./transfer.js";

/** Removes slides or elements, or a section without its slides. The documents of a slide stay, so it is back whole when its place in the deck is restored. */
export const remove = (bench: Bench, { target, ...guard }: Omit<Extract<DeckOp, { op: "delete" }>, "target"> & { target: DeckThings }): void => {
  const { draft } = bench;
  const named = namedIn(bench, target);
  if (named.kind === "section") {
    for (const id of named.ids) removeSection(bench, id);
    return;
  }
  mustBeRead(bench, { named, guard });
  if (named.kind === "slides") {
    draft.share([{ op: "delete", root: OUTLINE, ids: named.ids, force: true }]);
    return;
  }
  const there = elementsIn(draft.now);
  const all = named.ids.flatMap((id) => there.get(id) ?? []);
  for (const slide of new Set(all.map((one) => one.slide))) takeOff(draft, { slide, elements: all.filter((one) => one.slide === slide).map(({ element }) => element) });
};
