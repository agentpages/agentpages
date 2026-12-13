import { toggled } from "@agentpages/parts";
import { framing } from "./frame.js";
import { copying, moving, sightOf } from "./move.js";
import type { HandsPorts } from "./ports.js";
import type { Press } from "./press.js";
import type { UnderPointer } from "./under.js";

/** What a press does that selects: a drag moves what it is on, or a copy of it with Alt, and one from empty board draws a frame around what to select. */
export const picking = (ports: HandsPorts, { under: { held, picked }, isAdding, isCopying }: { under: UnderPointer; isAdding: boolean; isCopying: boolean }): Press => {
  const { session, newIds } = ports;
  if (held === undefined && picked !== undefined && !isAdding) session.select([picked]);
  return {
    begin: (from) => {
      if (picked === undefined) return framing({ from, within: session.around.at(-1) ?? null, beside: isAdding ? session.selected : [] });
      if (held === undefined && isAdding) session.select([...session.selected, picked]);
      const grabbed = { ids: session.selected, sight: sightOf(ports) };
      return isCopying ? copying(grabbed, { into: session.around.at(-1) ?? null, newId: newIds() }) : moving(grabbed);
    },
    click: () => {
      if (isAdding) session.select(picked === undefined ? session.selected : toggled(session.selected, picked));
      else session.select(picked === undefined ? [] : [picked]);
    },
  };
};
