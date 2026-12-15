import { DocExportingSchema, type LiveFiles } from "@agentpages/protocol";
import { markdownFile } from "../convert/markdown.js";
import { wordFile } from "../convert/word/file.js";
import { readIn } from "./cache.js";
import { checked } from "./checked.js";

/** A Markdown or Word file of a tab. */
export const exportOf: LiveFiles["export"] = async (document, asked) => {
  const exporting = checked(DocExportingSchema, asked);
  if (!exporting.ok) return exporting;
  const { format, names, at } = exporting.value;
  const doc = readIn(document);
  if (format === "docx") return { ok: true, value: await wordFile(doc, { names, at }) };
  const { text, losses } = markdownFile(doc, { names });
  return { ok: true, value: { blob: new TextEncoder().encode(text), losses } };
};
