import type { Capability } from "@agentpages/protocol";
import { type BoardToolHandlers, boardToolsOf } from "../boards/operations.js";
import { type DocToolHandlers, docToolsOf } from "../documents/operations.js";

export type EditingToolHandlers = DocToolHandlers & BoardToolHandlers;

/** The tools that edit live documents, of those whose models the Store advertises. */
export const editingTools = (capability: Capability, making: Parameters<typeof docToolsOf>[1]): Partial<EditingToolHandlers> => ({
  ...docToolsOf(capability, making),
  ...boardToolsOf(capability),
});
