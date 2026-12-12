import { type ConvertMethods, type FilesLimits, METHOD_SCHEMAS, type StateLimits, TOOL_SCHEMAS, type ToolsOf } from "@agentpages/protocol";
import { pagesExport } from "./export.js";
import { docImport } from "./import.js";
import type { Agent } from "../access/principal.js";
import { existingPage, shownPage } from "../pages/target.js";
import type { Handler, Shown } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";

type ConvertTools = ToolsOf<ConvertMethods>;

export type ConvertToolHandlers = {
  readonly [T in keyof ConvertTools]: Handler<ConvertTools[T]["params"], ConvertTools[T]["result"], Agent>;
};

export type ConvertMethodHandlers = {
  readonly [M in keyof ConvertMethods]: Shown<ConvertMethods[M]["params"], ConvertMethods[M]["result"]>;
};

/** The limits that files of documents keep to, and what prints pages. */
interface Limits {
  state: StateLimits;
  files: FilesLimits;
  renderer: Renderer | undefined;
}

/** Files of documents for an agent, who names the page by `pageId`. */
export const convertTools = ({ state, files: limits, renderer }: Limits): ConvertToolHandlers => ({
  pages_export: pagesExport({ limits, renderer })({ schemas: TOOL_SCHEMAS.pages_export, page: existingPage }),
  doc_import: docImport(state)({ schemas: TOOL_SCHEMAS.doc_import, page: existingPage }),
});

/** The same for a view, whose page is the one its link names: one implementation for a person and an agent. */
export const convertMethods = ({ state, files: limits, renderer }: Limits): ConvertMethodHandlers => ({
  "agentpages/pages/export": (url) => pagesExport({ limits, renderer })({ schemas: METHOD_SCHEMAS["agentpages/pages/export"], page: shownPage(url) }),
  "agentpages/doc/import": (url) => docImport(state)({ schemas: METHOD_SCHEMAS["agentpages/doc/import"], page: shownPage(url) }),
});
