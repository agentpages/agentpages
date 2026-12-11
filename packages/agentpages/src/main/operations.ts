import type { McpUiPermissions, PageInfo, TypeInfo } from "@agentpages/protocol";
import type { Store, Visitor } from "@agentpages/server";
import { SESSION_SCHEME } from "@agentpages/shell";
import * as v from "valibot";
import { frameOrigin, pageOfOrigin } from "../frame/origin.js";
import type { Tickets } from "../frame/ticket.js";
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
}

export interface OperationsContext {
  origin: string;
  store: Store;
  tickets: Tickets;
  now: () => number;
  openPage: Opening;
  visitorOf: (request: Request) => Promise<Visitor | undefined>;
}

const OpenSchema: v.GenericSchema<unknown, OpenRequest> = v.object({ url: v.string(), requestId: v.string(), within: v.exactOptional(v.string()) });

const HostSchema = v.object({ operation: v.string(), input: v.optional(v.unknown()), requestId: v.string() });

const ViewSchema = v.object({ method: v.string(), params: v.optional(v.unknown()), url: v.string(), requestId: v.string() });

const TICKET_MS = 60_000;

interface Operation<T> {
  schema: v.GenericSchema<unknown, T>;
  /** The `Answer` to the body a visitor posted. */
  answer: (body: T, principal: Visitor) => Promise<unknown>;
}

/** Answers what the shell posts for a visitor. A proof that is wrong is refused: it never makes a visitor anonymous. */
const operation = <T>({ visitorOf }: OperationsContext, { schema, answer }: Operation<T>): Route["answer"] =>
  browserPost(schema, async (body, request) => {
    const visitor = await visitorOf(request);
    return visitor === undefined ? refusal(401, { "www-authenticate": SESSION_SCHEME }) : Response.json(await answer(body, visitor));
  });

const opens =
  ({ origin, tickets, now, openPage }: OperationsContext): Operation<OpenRequest>["answer"] =>
  async ({ url, requestId, within }, visitor) => {
    const { answer, opened } = await openPage({ url, visitor, requestId });
    if (opened === undefined) return answer;
    const { page, type, view } = opened;
    const parent = within === undefined || !URL.canParse(within) ? undefined : pageOfOrigin(origin, new URL(within));
    const framer = parent === undefined ? {} : { within: frameOrigin(origin, parent) };
    const ticket = tickets.seal(page.pageId, { url, visitor, version: page.version, exp: now() + TICKET_MS, ...framer });
    const src = `${frameOrigin(origin, page.pageId)}/frame/${ticket}`;
    return { kind: "result", result: { page, type, permissions: view.permissions, src, visitor: visitor.kind } };
  };

/** What the shell asks for the viewer, by path. */
export const operationsOf = (context: OperationsContext): Record<"open" | "host" | "view", Route["answer"]> => {
  const { store } = context;
  return {
    open: operation(context, { schema: OpenSchema, answer: opens(context) }),
    host: operation(context, {
      schema: HostSchema,
      answer: ({ operation: name, input, requestId }, principal) => store.host({ operation: name, input, requestId, principal }),
    }),
    view: operation(context, {
      schema: ViewSchema,
      answer: ({ method, params, url, requestId }, principal) => store.view({ method, params, url, requestId, principal }),
    }),
  };
};
