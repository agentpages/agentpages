import { type ConvertMethods, type DownloadMethods, type FilesLimits, METHOD_SCHEMAS, type StateLimits, TOOL_SCHEMAS, type ToolsOf } from "@agentpages/protocol";
import type { Exporting } from "./convert.js";
import { pagesDownload } from "./download.js";
import { pagesExport } from "./export.js";
import { docImport } from "./import.js";
import type { Agent } from "../access/principal.js";
import { existingPage, shownPage } from "../pages/target.js";
import type { Handler, Shown } from "../pipeline/index.js";

type ConvertTools = ToolsOf<ConvertMethods>;

export type ConvertToolHandlers = {
  readonly [T in keyof ConvertTools]: Handler<ConvertTools[T]["params"], ConvertTools[T]["result"], Agent>;
};

export type ConvertMethodHandlers = {
  readonly [M in keyof ConvertMethods]: Shown<ConvertMethods[M]["params"], ConvertMethods[M]["result"]>;
};

export type DownloadMethodHandlers = {
  readonly [M in keyof DownloadMethods]: Shown<DownloadMethods[M]["params"], DownloadMethods[M]["result"]>;
};

/** The limits that files of pages keep to, what prints pages, and the queue that files wait in. */
interface Limits extends Omit<Exporting, "limits"> {
  files: FilesLimits;
}

/** Files of pages for an agent, who names the page by `pageId`. */
export const exportTools = ({ files: limits, ...making }: Limits): Pick<ConvertToolHandlers, "pages_export"> => ({
  pages_export: pagesExport({ limits, ...making })({ schemas: TOOL_SCHEMAS.pages_export, page: existingPage }),
});

/** Tabs of documents made of files, for an agent. */
export const importTools = (state: StateLimits): Pick<ConvertToolHandlers, "doc_import"> => ({
  doc_import: docImport(state)({ schemas: TOOL_SCHEMAS.doc_import, page: existingPage }),
});

/** The same for a view, whose page is the one its link names, and a copy of the page for whoever reads it. */
export const exportMethods = ({ files: limits, ...making }: Limits): Pick<ConvertMethodHandlers, "agentpages/pages/export"> & DownloadMethodHandlers => ({
  "agentpages/pages/download": (url) => pagesDownload({ limits, ...making })({ schemas: METHOD_SCHEMAS["agentpages/pages/download"], page: shownPage(url) }),
  "agentpages/pages/export": (url) => pagesExport({ limits, ...making })({ schemas: METHOD_SCHEMAS["agentpages/pages/export"], page: shownPage(url) }),
});

export const importMethods = (state: StateLimits): Pick<ConvertMethodHandlers, "agentpages/doc/import"> => ({
  "agentpages/doc/import": (url) => docImport(state)({ schemas: METHOD_SCHEMAS["agentpages/doc/import"], page: shownPage(url) }),
});
