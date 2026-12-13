import { toggled } from "@agentpages/parts";
import type { Canvas } from "../canvas/canvas.js";
import type { Scene } from "../draw/scene.js";
import type { Session } from "../session/session.js";
import { framing } from "./frame.js";
import { moving, sightOf } from "./move.js";
import type { Press } from "./press.js";
import type { UnderPointer } from "./under.js";

export interface PickerPorts {
  canvas: Canvas;
  scene: Scene;
  session: Session;
}

/** What a press does that selects: a drag moves what it is on, and one from empty board draws a frame around what to select. */
export const picking = (ports: PickerPorts, { under: { held, picked }, isAdding }: { under: UnderPointer; isAdding: boolean }): Press => {
  const { session } = ports;
  if (held === undefined && picked !== undefined && !isAdding) session.select([picked]);
  return {
    begin: (from) => {
      if (picked === undefined) return framing({ from, within: session.around.at(-1) ?? null, beside: isAdding ? session.selected : [] });
      if (held === undefined && isAdding) session.select([...session.selected, picked]);
      return moving({ ids: session.selected, sight: sightOf(ports) });
    },
    click: () => {
      if (isAdding) session.select(picked === undefined ? session.selected : toggled(session.selected, picked));
      else session.select(picked === undefined ? [] : [picked]);
    },
  };
};
