import { DocExportingSchema, type LiveFiles } from "@agentpages/protocol";
import { markdownFile } from "../convert/markdown.js";
import { wordFile } from "../convert/word/file.js";
import { checked } from "./checked.js";
import { documentIn, folded } from "./fold.js";

/** A Markdown or Word file of a tab. */
export const exportOf: LiveFiles["export"] = async ({ parts }, asked) => {
  const exporting = checked(DocExportingSchema, asked);
  if (!exporting.ok) return exporting;
  const { format, names } = exporting.value;
  const doc = documentIn(folded(parts));
  if (format === "docx") return { ok: true, value: await wordFile(doc, { names }) };
  const { text, losses } = markdownFile(doc, { names });
  return { ok: true, value: { blob: new TextEncoder().encode(text), losses } };
};
