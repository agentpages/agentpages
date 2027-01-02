import type { McpUiPermissions, PageInfo, TypeInfo, ViewerAccess } from "@agentpages/protocol";
import type { Store, Visitor } from "@agentpages/server";
import { SESSION_SCHEME } from "@agentpages/shell";
import * as v from "valibot";
import { type Addressing, frameSrc } from "../frame/ticket.js";
import { browserPost } from "../http/post.js";
import { refusal } from "../http/refusal.js";
import type { Route } from "../http/site.js";
import type { Opening } from "../open/page.js";

/** The body of `POST /open`. */
export interface OpenRequest {
  url: string;
  requestId: string;
  /** The frame origin of the page whose view shows this one in a frame of its own. */
  within?: string;
}

/** The result of `POST /open`. */
export interface OpenedView {
  page: PageInfo;
  type?: TypeInfo;
  /** What the iframe asks the browser to allow. */
  permissions?: McpUiPermissions;
  /** Where the iframe loads the view from, for the next minute. */
  src: string;
  /** Who the page was opened for. */
  visitor: Visitor["kind"];
  /** What they may do to the page. */
  viewerAccess: ViewerAccess;
}

export interface OperationsContext extends Addressing {
  store: Store;
  openPage: Opening;
  visitorOf: (request: Request) => Promise<Visitor | undefined>;
}

const OpenSchema: v.GenericSchema<unknown, OpenRequest> = v.object({ url: v.string(), requestId: v.string(), within: v.exactOptional(v.string()) });

const HostSchema = v.object({ operation: v.string(), input: v.optional(v.unknown()), requestId: v.string() });

const ViewSchema = v.object({ method: v.string(), params: v.optional(v.unknown()), url: v.string(), requestId: v.string() });

interface Operation<T> {
  schema: v.GenericSchema<unknown, T>;
  /** The `Answer` to the body a visitor posted. `signal` is aborted when their browser no longer waits for it. */
  answer: (body: T, from: { principal: Visitor; signal: AbortSignal }) => Promise<unknown>;
}

/** Answers what the shell posts for a visitor. A proof that is wrong is refused: it never makes a visitor anonymous. */
const operation = <T>({ store, visitorOf }: OperationsContext, { schema, answer }: Operation<T>): Route["answer"] =>
  browserPost({ schema, maxBytes: store.capability.limits.maxRequestBytes }, async (body, request) => {
    const visitor = await visitorOf(request);
    return visitor === undefined ? refusal(401, { "www-authenticate": SESSION_SCHEME }) : Response.json(await answer(body, { principal: visitor, signal: request.signal }));
  });

const opens =
  ({ openPage, ...addressing }: OperationsContext): Operation<OpenRequest>["answer"] =>
  async ({ url, requestId, within }, { principal: visitor }) => {
    const { answer, opened } = await openPage({ url, visitor, requestId });
    if (opened === undefined) return answer;
    const { page, type, view, viewerAccess } = opened;
    const src = frameSrc(addressing, { page, url, visitor, within });
    return { kind: "result", result: { page, type, permissions: view.permissions, src, visitor: visitor.kind, viewerAccess } };
  };

/** What the shell asks for the viewer, by path. */
export const operationsOf = (context: OperationsContext): Record<"open" | "host" | "view", Route["answer"]> => {
  const { store } = context;
  return {
    open: operation(context, { schema: OpenSchema, answer: opens(context) }),
    host: operation(context, {
      schema: HostSchema,
      answer: ({ operation: name, input, requestId }, from) => store.host({ operation: name, input, requestId, ...from }),
    }),
    view: operation(context, {
      schema: ViewSchema,
      answer: ({ method, params, url, requestId }, { principal }) => store.view({ method, params, url, requestId, principal }),
    }),
  };
};
