import { DOC_FORMATS, DOC_IMPORT, type LiveFiles } from "@agentpages/protocol";
import { exportOf } from "./export.js";
import { importOf } from "./import.js";

/** Markdown and Word files of a tab, and tabs of Word files. */
export const proseFiles: LiveFiles = { exports: DOC_FORMATS, imports: [DOC_IMPORT], export: exportOf, import: importOf };
