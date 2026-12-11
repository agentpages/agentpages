import { LIVE_SCHEMAS, type LiveReadParams, type LiveReadResult } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import type { Page } from "../pages/records.js";
import { existingPage } from "../pages/target.js";
import { countIn, type Deps, type Handler, ok, type Outcome, query, refuse } from "../pipeline/index.js";
import { type DocumentId, pageScope, revisionKey } from "../state/keys.js";
import { liveModels } from "../types/conform.js";
import { found, foundAt, modelOf } from "./find.js";

export interface Reading {
  deps: Deps;
  page: Page;
  named: DocumentId;
  /** The revision to read. Without it, the document as it is. */
  revision?: number;
  /** What to show of it, in the form the model of the collection defines. */
  view: unknown;
}

/** What an agent reads of a live document: what its model shows of it, as it is or as a revision left it. */
export const shown = async (tx: Reader, { deps, page, named, revision, view }: Reading): Promise<Outcome<LiveReadResult>> => {
  const models = await liveModels(tx, page);
  const model = models.get(named.collection);
  if (model === undefined) return refuse({ error: "InvalidParams", message: `The collection ${named.collection} is not live.` });
  const scope = pageScope(page.info.pageId);
  const at = { scope, named, revision: revision ?? countIn(await tx.get(revisionKey(scope, named)), "revision") };
  const read = revision === undefined ? ok(await found(tx, { deps, sought: { ...at, models } })) : await foundAt(tx, at);
  if (!read.ok) return read;
  const answer = modelOf(deps, model).read(read.value.document, view);
  return answer.ok ? ok({ revision: at.revision, answer: answer.value }) : answer;
};

/** What an agent who owns the page reads of one of its live documents. */
export const liveRead: Handler<LiveReadParams, LiveReadResult, Agent> = query<LiveReadParams, Page, LiveReadResult, Agent>(LIVE_SCHEMAS.read, {
  target: existingPage(NEED.read),
  run: ({ deps, params: { collection, id, view, ...asked }, target: page }, tx) => shown(tx, { deps, page, named: { collection, id }, view, ...asked }),
});
