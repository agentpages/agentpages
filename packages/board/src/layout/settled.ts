import type { BoardBox } from "@agentpages/protocol";
import type { BoardScene } from "../document/scene.js";
import type { BoardElement } from "../elements/types.js";

/** An element with a place of its own: any but a line or a group. */
export type SettledElement = Extract<BoardElement, { at: unknown }>;

interface Settled {
  elements: ReadonlyMap<string, SettledElement>;
  boxes: ReadonlyMap<string, BoardBox>;
}

/** Each element of a board with a place of its own, and its box, by its id. */
export const settledIn = (scene: BoardScene): Settled => {
  const elements = new Map([...scene.elements].flatMap(([id, element]) => ("at" in element ? [[id, element]] : [])));
  return { elements, boxes: new Map([...scene.boxes].filter(([id]) => elements.has(id))) };
};
