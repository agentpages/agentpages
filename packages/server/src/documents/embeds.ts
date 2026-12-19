import type { DocChange, DocEditParams, DocNames, DocOp } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import type { Principal } from "../access/principal.js";
import { edited } from "../live/edit.js";
import { metaKey } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { readPage } from "../pages/target.js";
import { type Context, ok, type Outcome, refuse } from "../pipeline/index.js";

/** A page shown in a document by its id, as an agent writes it: `::page{id=<pageId>}`. */
const BY_ID = /::page\{\s*id\s*=\s*"?([0-9a-f-]{36})"?\s*\}/gu;

const idsIn = (ops: readonly DocOp[]): string[] =>
  [...new Set(ops.flatMap((op) => ("content" in op && "markdown" in op.content ? [...op.content.markdown.matchAll(BY_ID)].map(([, id]) => String(id)) : [])))];

const withLinks = (op: DocOp, links: ReadonlyMap<string, string>): DocOp =>
  "content" in op && "markdown" in op.content
    ? { ...op, content: { markdown: op.content.markdown.replaceAll(BY_ID, (...[, id]: string[]) => `::page{url="${String(links.get(String(id)))}"}`) } }
    : op;

/**
 * The ops with each page they show by its id written as its link, which the agent may share because it owns the page.
 * Showing a page shares its link with everyone who can read the document.
 */
const linkedOps = async (tx: Tx, { principal, ops }: { principal: Principal; ops: readonly DocOp[] }): Promise<Outcome<DocOp[]>> => {
  const ids = idsIn(ops);
  if (ids.length === 0) return ok([...ops]);
  const stored = await tx.getMany(ids.map(metaKey));
  const links = new Map<string, string>();
  for (const [at, id] of ids.entries()) {
    const page = readPage(stored[at], { principal });
    if (!page.ok) return refuse({ error: "NotFound", code: "page_none", message: `You own no page ${id}. Show a page you own, or write its link as ::page{url="…"}.` });
    links.set(id, page.value.info.url);
  }
  return ok(ops.map((op) => withLinks(op, links)));
};


interface Editing extends Omit<Parameters<typeof edited>[1], "context" | "edit"> {
  context: Context<DocEditParams, Page>;
  names: DocNames;
}

/** An agent's edit of a tab, with the pages it shows by their ids written as their links. */
export const editedWithLinks = async (tx: Tx, { context, names, ...place }: Editing): ReturnType<typeof edited> => {
  const { ops, suggest = false } = context.params;
  const linked = await linkedOps(tx, { principal: context.principal, ops });
  return linked.ok ? edited(tx, { ...place, context, edit: { ops: linked.value, suggest, names } satisfies DocChange }) : linked;
};
