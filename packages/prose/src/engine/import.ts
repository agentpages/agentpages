import { DOC_IMPORT, DocEditingSchema, type DocNames, type LiveFiles, type LiveImport, type LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { fromWord } from "../convert/word-import.js";
import { edit } from "../edit/edit.js";
import { schema } from "../model/schema.js";
import { checked } from "./checked.js";
import { randomFrom } from "./digest.js";
import { editWritten } from "./edited.js";
import { unwritten } from "./fold.js";

const NOT_WORD: LiveVerdict<never> = { ok: false, refusal: { error: "InvalidParams", message: "The file is not a Word file (.docx), which is all that a tab is made of. Write other text into the document instead." } };

/** A file names nothing a chip could point to. */
const NO_NAMES: DocNames = { tabs: [], enums: [], people: [], me: String() };

/** An update that writes Markdown into a new document, as a client would, and what the document could not hold. */
const tabOf = (markdown: string, losses: readonly string[]): LiveVerdict<LiveImport> => {
  const random = randomFrom(markdown);
  const editing = checked(DocEditingSchema, { ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }], names: NO_NAMES });
  const result = editing.ok ? edit(schema.node("doc"), { ...editing.value, random }) : { refusal: editing.refusal };
  if ("refusal" in result) return { ok: false, refusal: result.refusal };
  const yjs = unwritten();
  yjs.clientID = Math.floor(random() * 2 ** 31);
  editWritten(yjs, result.transform);
  return { ok: true, value: { update: Y.encodeStateAsUpdate(yjs), losses: [...losses, ...result.notices] } };
};

/** A new tab of a Word file. */
export const importOf: LiveFiles["import"] = async ({ format, blob }) => {
  if (format !== DOC_IMPORT) return NOT_WORD;
  const read = await fromWord(blob).catch(() => null);
  return read === null ? NOT_WORD : tabOf(read.markdown, read.losses);
};
