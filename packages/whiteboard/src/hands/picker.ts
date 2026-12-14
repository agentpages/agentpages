import { toggled } from "@agentpages/parts";
import { framing } from "./frame.js";
import { copying, moving, sightOf } from "./move.js";
import type { HandsPorts } from "./ports.js";
import type { Press } from "./press.js";
import type { UnderPointer } from "./under.js";

/** What a press does that selects: a drag moves what it is on, or a copy of it with Alt, and one from empty board draws a frame around what to select. */
export const picking = (ports: HandsPorts, { under: { held, picked }, isAdding, isCopying }: { under: UnderPointer; isAdding: boolean; isCopying: boolean }): Press => {
  const { session, newIds } = ports;
  if (picked === undefined) {
    return {
      begin: (from) => framing({ from, within: session.around.at(-1) ?? null, beside: isAdding ? session.selected : undefined }),
      click: () => { if (!isAdding) session.select(session.selected.slice(session.selected.length)); },
    };
  }
  if (held === undefined && !isAdding) session.select([picked]);
  return {
    begin: () => {
      if (held === undefined && isAdding) session.select([...session.selected, picked]);
      const grabbed = { ids: session.selected, sight: sightOf(ports) };
      return isCopying ? copying(grabbed, { into: session.around.at(-1) ?? null, newId: newIds() }) : moving(grabbed);
    },
    click: () => {
      session.select(isAdding ? toggled(session.selected, picked) : [picked]);
    },
  };
};
