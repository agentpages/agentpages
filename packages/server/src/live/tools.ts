import type { Tx } from "@agentpages/storage";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { rememberedBy } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { existingPage, readablePage } from "../pages/target.js";
import { type After, type Context, type Handler, type Memory, mutation, type Mutation, type Outcome, query, type Schemas, slowMutation } from "../pipeline/index.js";
import { taught } from "../types/guides.js";

type Run<P, R> = (context: Context<P, Page, Agent>, tx: Tx) => Promise<Outcome<R>>;

interface Editing<P, R> {
  seqIn: (result: R) => number;
  run: Run<P, R>;
}

type Edit = { opId: string; pageId: string };

const editing = <P extends Edit, R>({ seqIn, run }: Editing<P, R>): Mutation<P, Page, R> => ({
  target: existingPage(NEED.write),
  remembers: ({ pageId }) => rememberedBy(pageId),
  created: (result) => ({ seq: seqIn(result) }),
  run: taught(run),
});

/** An edit of the live documents of a page by an agent who owns it, made once however often its request arrives. */
export const pageEdit = <P extends Edit, R>(schemas: Schemas<P, R>, edit: Editing<P, R>): Handler<P, R, Agent> => mutation<P, Page, R>(schemas, editing(edit));

type SlowEditing<P, Made, R> = Editing<P, Made> & After<Made, R> & { memory: Memory<P, Page, Made> };

/** The same, with an answer that says more than what is stored. */
export const slowPageEdit = <P extends Edit, Made, R>(schemas: Schemas<P, R>, { memory, after, ...edit }: SlowEditing<P, Made, R>): Handler<P, R, Agent> =>
  slowMutation<P, Page, Made, R>(schemas, { ...editing(edit), memory, after });

/** What an agent who owns a page reads of its live documents. */
export const pageRead = <P extends { pageId: string }, R>(schemas: Schemas<P, R>, run: Run<P, R>): Handler<P, R, Agent> => query<P, Page, R, Agent>(schemas, { target: readablePage(), run: taught(run) });
