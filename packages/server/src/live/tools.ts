import type { Tx } from "@agentpages/storage";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { rememberedBy } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { existingPage, readablePage } from "../pages/target.js";
import { type Context, type Handler, type Memory, type Outcome, parsed, query, type Schemas, stagedMutation } from "../pipeline/index.js";

/** What a page edit returns, and the commit it created if any. */
export interface PageEdited<R> {
  result: R;
  committed?: number | undefined;
}

type Run<P, R> = (context: Context<P, Page, Agent>, tx: Tx) => Promise<Outcome<R>>;

type Edit = { opId: string; pageId: string };

/** What an edit stores, what a repeat recalls of it, and the answer that is made of it once its transaction is over. */
interface Staging<P, M, R> {
  run: Run<P, M>;
  memory: Memory<P, Page, M>;
  answer: (made: M) => Promise<R>;
}

/** An edit of the live documents of a page by an agent who owns it, made once however often its request arrives. */
export const stagedPageEdit = <P extends Edit, M extends Omit<PageEdited<unknown>, "result">, R>(schemas: Schemas<P, R>, staging: Staging<P, M, R>): Handler<P, R, Agent> =>
  stagedMutation<P, Page, M, R>(schemas, {
    ...staging,
    target: existingPage(NEED.write),
    remembers: ({ pageId }) => rememberedBy(pageId),
    created: ({ committed }) => (committed === undefined ? {} : { seq: committed }),
  });

/** The same, answering with its result. */
export const pageEdit = <P extends Edit, R>(schemas: Schemas<P, R>, run: Run<P, PageEdited<R>>): Handler<P, R, Agent> =>
  stagedPageEdit<P, PageEdited<R>, R>(schemas, {
    run,
    memory: {
      kept: ({ result, committed }) => (committed === undefined ? { result } : { result, committed }),
      recalled: (_, { kept }) => Promise.resolve({ result: parsed(schemas.result, kept.result), committed: Object.hasOwn(kept, "committed") ? Number(kept.committed) : undefined }),
    },
    answer: ({ result }) => Promise.resolve(result),
  });

/** What an agent who owns a page reads of its live documents. */
export const pageRead = <P extends { pageId: string }, R>(schemas: Schemas<P, R>, run: Run<P, R>): Handler<P, R, Agent> => query<P, Page, R, Agent>(schemas, { target: readablePage(), run });
