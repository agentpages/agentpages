import type { Tx } from "@agentpages/storage";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { rememberedBy } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { existingPage, readablePage } from "../pages/target.js";
import { type Context, type Handler, mutation, type Outcome, query, type Schemas } from "../pipeline/index.js";
import { taught } from "../types/guides.js";

type Run<P, R> = (context: Context<P, Page, Agent>, tx: Tx) => Promise<Outcome<R>>;

interface Editing<P, R> {
  seqIn: (result: R) => number;
  run: Run<P, R>;
}

/** An edit of the live documents of a page by an agent who owns it, made once however often its request arrives. */
export const pageEdit = <P extends { opId: string; pageId: string }, R>(schemas: Schemas<P, R>, { seqIn, run }: Editing<P, R>): Handler<P, R, Agent> =>
  mutation<P, Page, R>(schemas, {
    target: existingPage(NEED.write),
    remembers: ({ pageId }) => rememberedBy(pageId),
    created: (result) => ({ seq: seqIn(result) }),
    run: taught(run),
  });

/** What an agent who owns a page reads of its live documents. */
export const pageRead = <P extends { pageId: string }, R>(schemas: Schemas<P, R>, run: Run<P, R>): Handler<P, R, Agent> => query<P, Page, R, Agent>(schemas, { target: readablePage(), run: taught(run) });
