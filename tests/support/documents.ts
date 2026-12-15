import { PROSE, type TypesPublishParams } from "@agentpages/protocol";
import { proseModel } from "@agentpages/prose";
import { isObject } from "./json.ts";
import { DOC_CAPABILITY } from "./doc-world.ts";
import { HTML, op, PAGE, type World, world } from "./store.ts";

/** A type whose pages are documents, with an editor that shows nothing. */
export const DOC_TYPE: Omit<TypesPublishParams, "opId" | "baseVersion"> = {
  typeId: "doc",
  title: "Document",
  description: "",
  guides: {},
  collections: { body: { live: "prose" } },
  exports: {},
  content: { html: HTML },
};

export type Call = [string, Record<string, unknown>];

/** Makes `PAGE` a document. */
export const NEW_DOCUMENT: Call = ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Plan", content: { kind: "type", typeId: "doc" } }];

export const docEdit = (opNumber: number, ...ops: unknown[]): Call => ["doc_edit", { opId: op(opNumber), pageId: PAGE, ops }];

export const docRead = (view: unknown, tab = "main"): Call => ["doc_read", { pageId: PAGE, tab, view }];

/** The same request, for a tab of the document. */
export const inTab = (tab: string, [name, input]: Call): Call => [name, { ...input, tab }];

/** Writes Markdown at the end of `PAGE`. */
export const writing = (opNumber: number, markdown: string): Call => docEdit(opNumber, { op: "insert", at: { root: true }, side: "end", content: { markdown } });

/** The text that an edit or a read answered. */
export const textIn = (answer: unknown): string => {
  if (!isObject(answer) || typeof answer.text !== "string") throw new Error(`It has no text: ${JSON.stringify(answer)}`);
  return answer.text;
};

/** A Store that has the model of documents. */
export const documentWorld = (): World => world({ ports: { models: new Map([[PROSE, proseModel]]) }, config: { capability: DOC_CAPABILITY } });
