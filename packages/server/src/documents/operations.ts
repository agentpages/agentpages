import { type Capability, type DocTools, PROSE } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Exporting } from "../convert/convert.js";
import { type ConvertToolHandlers, exportTools, importTools } from "../convert/operations.js";
import type { Handler } from "../pipeline/index.js";
import { docEdit } from "./edit.js";
import { docRead } from "./read.js";

export type DocToolHandlers = { readonly [T in keyof DocTools]: Handler<DocTools[T]["params"], DocTools[T]["result"], Agent> } & ConvertToolHandlers;

/** The tools of documents, of a Store that advertises their model, with import when it has files too, and export of any page where it has files and state. */
export const docToolsOf = ({ state, files }: Capability, making: Omit<Exporting, "limits">): Partial<DocToolHandlers> => ({
  ...(files && state && exportTools({ files, ...making })),
  ...(state?.models.includes(PROSE) === true && { doc_edit: docEdit(state), doc_read: docRead, ...(files && importTools(state)) }),
});
