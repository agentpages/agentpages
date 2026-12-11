import type { Capability, ToolName, Tools } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { COMMENTS_TOOLS } from "../comments/operations.js";
import { type FilesToolHandlers, filesTools } from "../files/operations.js";
import { PAGES_TOOLS } from "../pages/operations.js";
import type { Handler } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { type RenderToolHandlers, renderTools } from "../render/operations.js";
import { type StateToolHandlers, stateTools } from "../state/operations.js";
import { TYPES_TOOLS } from "../types/operations.js";

type FeatureToolHandlers = StateToolHandlers & FilesToolHandlers & RenderToolHandlers;

type ToolHandlers = {
  readonly [T in Exclude<ToolName, keyof FeatureToolHandlers>]: Handler<Tools[T]["params"], Tools[T]["result"], Agent>;
} & Partial<FeatureToolHandlers>;

/**
 * The tools of a Store that advertises `capability` and renders with `renderer`. A tool that is not here does not
 * compile, and the tools of a feature exist exactly when the Store advertises it.
 */
export const toolsOf = ({ state, files }: Capability, renderer: Renderer | undefined): ToolHandlers => ({
  ...PAGES_TOOLS,
  ...TYPES_TOOLS,
  ...COMMENTS_TOOLS,
  ...(state && stateTools(state)),
  ...(files && filesTools(files)),
  ...(renderer && renderTools(renderer)),
});
