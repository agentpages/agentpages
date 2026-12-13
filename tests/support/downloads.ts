import { fromBase64, METHOD_SCHEMAS, type PagesDownloadResult } from "@agentpages/protocol";
import type { Ports } from "@agentpages/server";
import JSZip from "jszip";
import { type DocWorld, docWorld, outcomeOf } from "./doc-world.ts";
import { ask, op, resultOf } from "./store.ts";

export const DOWNLOAD = "agentpages/pages/download";

export const MD = { format: "md" };
export const DOCX = { format: "docx" };
export const PDF = { format: "pdf" };

/** The input of a `doc_edit` that writes Markdown at the end of a tab. */
export const insert = (opNumber: number, markdown: string): Record<string, unknown> => ({ opId: op(opNumber), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }] });

/** The params of a commit of one change to the page scope. */
export const committing = (opNumber: number, change: Record<string, unknown>): Record<string, unknown> => ({ opId: op(opNumber), scope: "page", ops: [change] });

/** A document with one line, which anyone with its link may read and nobody may write. */
export const readable = async (ports: Partial<Pick<Ports, "renderer" | "limiter">> = {}): Promise<DocWorld> => {
  const doc = await docWorld(ports);
  await doc.agent("doc_edit", insert(1, "We ship on <u>Friday</u>"));
  await doc.agent("pages_set_access", { opId: op(2), access: "link-read" });
  return doc;
};

/** What someone without an account, who holds the link of the page, is answered. */
export const asAnyone = async ({ target, url }: Pick<DocWorld, "target" | "url">, request: { method: string; params: unknown }): Promise<unknown> =>
  outcomeOf(await ask(target, { ...request, url }));

/** The file that someone without an account downloads. */
export const downloaded = async ({ target, url }: DocWorld, params: unknown): Promise<PagesDownloadResult> =>
  resultOf(METHOD_SCHEMAS[DOWNLOAD].result, await ask(target, { method: DOWNLOAD, params, url }));

export const textOf = ({ blob }: PagesDownloadResult): string => new TextDecoder().decode(fromBase64(blob));

/** The text of every part of a Word file, its properties too. */
export const partsOf = async ({ blob }: PagesDownloadResult): Promise<string> => {
  const zip = await JSZip.loadAsync(fromBase64(blob));
  return (await Promise.all(Object.values(zip.files).map((file) => file.async("string")))).join("\n");
};
