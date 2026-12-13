import type { Capability, DeckEditor, ToolName, Tools } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { COMMENTS_TOOLS } from "../comments/operations.js";
import { type FilesToolHandlers, filesTools } from "../files/operations.js";
import { PAGES_TOOLS } from "../pages/operations.js";
import type { Handler } from "../pipeline/index.js";
import { type RenderToolHandlers, renderTools } from "../render/operations.js";
import { type StateToolHandlers, stateTools } from "../state/operations.js";
import { TYPES_TOOLS } from "../types/operations.js";
import { type EditingToolHandlers, editingTools } from "./editing.js";

type FeatureToolHandlers = StateToolHandlers & FilesToolHandlers & RenderToolHandlers & EditingToolHandlers;

type ToolHandlers = {
  readonly [T in Exclude<ToolName, keyof FeatureToolHandlers>]: Handler<Tools[T]["params"], Tools[T]["result"], Agent>;
} & Partial<FeatureToolHandlers>;

/**
 * The tools of a Store that advertises `capability`, over its ports. A tool that is not here does not
 * compile, and the tools of a feature exist exactly when the Store advertises it.
 */
export const toolsOf = (capability: Capability, { renderer, decks }: { renderer?: Parameters<typeof renderTools>[0]; decks?: DeckEditor }): ToolHandlers => ({
  ...PAGES_TOOLS,
  ...TYPES_TOOLS,
  ...COMMENTS_TOOLS,
  ...(capability.state && stateTools(capability.state)),
  ...(capability.files && filesTools(capability.files)),
  ...(renderer && renderTools(renderer)),
  ...editingTools(capability, decks),
});
