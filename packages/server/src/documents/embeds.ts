import type { DocOp } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import type { Principal } from "../access/principal.js";
import { metaKey } from "../pages/keys.js";
import { readPage } from "../pages/target.js";
import { ok, type Outcome, refuse } from "../pipeline/index.js";

/** A page shown in a document by its id, as an agent writes it: `::page{id=<pageId>}`. */
const BY_ID = /::page\{\s*id\s*=\s*"?(?<id>[0-9a-f-]{36})"?\s*\}/gu;

const idsIn = (ops: readonly DocOp[]): string[] =>
  [...new Set(ops.flatMap((op) => ("content" in op && "markdown" in op.content ? [...op.content.markdown.matchAll(BY_ID)].map(({ groups }) => String(groups?.id)) : [])))];

const withLinks = (op: DocOp, links: ReadonlyMap<string, string>): DocOp =>
  "content" in op && "markdown" in op.content
    ? { ...op, content: { markdown: op.content.markdown.replaceAll(BY_ID, (...[, id]: string[]) => `::page{url="${String(links.get(String(id)))}"}`) } }
    : op;

/**
 * The ops with each page they show by its id written as its link, which the agent may share because it owns the page.
 * Showing a page shares its link with everyone who can read the document.
 */
export const linkedOps = async (tx: Tx, { principal, ops }: { principal: Principal; ops: readonly DocOp[] }): Promise<Outcome<DocOp[]>> => {
  const ids = idsIn(ops);
  if (ids.length === 0) return ok([...ops]);
  const pages = (await tx.getMany(ids.map(metaKey))).map((stored) => readPage(stored, { principal, link: "" }));
  const missing = ids.find((_id, at) => pages[at]?.ok !== true);
  if (missing !== undefined) return refuse({ error: "NotFound", code: "page_none", message: `You own no page ${missing}. Show a page you own, or write its link as ::page{url="…"}.` });
  const links = new Map(ids.map((id, at) => [id, pages[at]?.ok === true ? pages[at].value.info.url : ""]));
  return ok(ops.map((op) => withLinks(op, links)));
};

