import { thingsIn } from "@agentpages/things";
import * as Y from "yjs";
import { OUTLINE } from "../deck/outline.js";
import { ELEMENTS } from "../slide/slide.js";

const namedIn = (yjs: Y.Doc, root: string): string[] => [...thingsIn(new Map(yjs.getMap(root).entries())).keys()];

/** Whether an element with this id is or was on a slide. */
export const hasHad = (yjs: Y.Doc, id: string): boolean => yjs.getMap(ELEMENTS).has(`${id}/kind`);

/** Every id that something in a deck has or had, from the document of the deck and those of its slides. */
export const idsEver = ({ deck, slides }: { deck: Y.Doc; slides: ReadonlyMap<string, Y.Doc> }): Set<string> =>
  new Set([...namedIn(deck, OUTLINE), ...namedIn(deck, "styles"), ...slides.keys(), ...[...slides.values()].flatMap((yjs) => namedIn(yjs, ELEMENTS))]);
