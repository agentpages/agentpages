import { type Capability, type DocTools, PROSE } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Handler } from "../pipeline/index.js";
import { docEdit } from "./edit.js";
import { docRead } from "./read.js";

export type DocToolHandlers = { readonly [T in keyof DocTools]: Handler<DocTools[T]["params"], DocTools[T]["result"], Agent> };

/** The tools of documents, of a Store that advertises their model. */
export const docToolsOf = ({ state }: Capability): Partial<DocToolHandlers> =>
  state?.models.includes(PROSE) === true ? { doc_edit: docEdit(state), doc_read: docRead } : {};
