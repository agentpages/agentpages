import { type Capability, PROSE, type ToolName, type Tools } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { COMMENTS_TOOLS } from "../comments/operations.js";
import { type ConvertToolHandlers, convertTools } from "../convert/operations.js";
import { type DocToolHandlers, docToolsOf } from "../documents/operations.js";
import { type FilesToolHandlers, filesTools } from "../files/operations.js";
import { PAGES_TOOLS } from "../pages/operations.js";
import type { Handler } from "../pipeline/index.js";
import { type StateToolHandlers, stateTools } from "../state/operations.js";
import { TYPES_TOOLS } from "../types/operations.js";

/** Tools of later units. `call` answers them with "method not found" until their unit takes them off this list. */
type ToolNotYet = "pages_render";

type Always = Exclude<ToolName, ToolNotYet | keyof StateToolHandlers | keyof FilesToolHandlers | keyof DocToolHandlers | keyof ConvertToolHandlers>;

type ToolHandlers = {
  readonly [T in Always]: Handler<Tools[T]["params"], Tools[T]["result"], Agent>;
} & Partial<StateToolHandlers> &
  Partial<FilesToolHandlers> &
  Partial<DocToolHandlers> &
  Partial<ConvertToolHandlers>;

/**
 * The tools of a Store that advertises `capability`. A tool that is neither here nor on the list above does not
 * compile, and the tools of a feature exist exactly when the Store advertises it.
 */
export const toolsOf = (capability: Capability): ToolHandlers => ({
  ...PAGES_TOOLS,
  ...TYPES_TOOLS,
  ...COMMENTS_TOOLS,
  ...(capability.state && stateTools(capability.state)),
  ...(capability.files && filesTools(capability.files)),
  ...docToolsOf(capability),
  ...(capability.files && capability.state?.models.includes(PROSE) === true && convertTools({ state: capability.state, files: capability.files })),
});
