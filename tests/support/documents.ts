import type { TypesPublishParams } from "@agentpages/protocol";
import { HTML, op, PAGE } from "./store.ts";

/** A type whose pages are documents, with an editor that shows nothing. */
export const DOC_TYPE: Omit<TypesPublishParams, "opId" | "baseVersion"> = {
  typeId: "doc",
  title: "Document",
  description: "",
  instructions: "",
  collections: { body: { live: "prose" } },
  exports: {},
  content: { html: HTML },
};

export type Call = [string, Record<string, unknown>];

/** Makes `PAGE` a document. */
export const NEW_DOCUMENT: Call = ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Plan", content: { kind: "type", typeId: "doc" } }];

export const docEdit = (opNumber: number, ...ops: unknown[]): Call => ["doc_edit", { opId: op(opNumber), pageId: PAGE, ops }];

export const docRead = (view: unknown): Call => ["doc_read", { pageId: PAGE, view }];

/** Writes Markdown at the end of `PAGE`. */
export const writing = (opNumber: number, markdown: string): Call => docEdit(opNumber, { op: "insert", at: { root: true }, side: "end", content: { markdown } });
