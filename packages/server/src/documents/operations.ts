import { type Capability, type DocTools, PROSE } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { type ConvertToolHandlers, convertTools } from "../convert/operations.js";
import type { Handler } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { docEdit } from "./edit.js";
import { docRead } from "./read.js";

export type DocToolHandlers = { readonly [T in keyof DocTools]: Handler<DocTools[T]["params"], DocTools[T]["result"], Agent> } & ConvertToolHandlers;

/** The tools of documents, of a Store that advertises their model, and those of their files when it has files too. */
export const docToolsOf = ({ state, files }: Capability, renderer: Renderer | undefined): Partial<DocToolHandlers> =>
  state?.models.includes(PROSE) === true
    ? { doc_edit: docEdit(state), doc_read: docRead, ...(files && convertTools({ state, files, renderer })) }
    : {};
