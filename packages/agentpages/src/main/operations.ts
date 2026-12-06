import type { McpUiPermissions, PageInfo, TypeInfo } from "@agentpages/protocol";
import type { Store, Visitor } from "@agentpages/server";
import * as v from "valibot";
import { frameOrigin } from "../frame/origin.js";
import type { Tickets } from "../frame/ticket.js";
import { browserPost } from "../http/post.js";
import type { Route } from "../http/site.js";
import type { Opening } from "../open/page.js";

/** The body of `POST /open`. */
export interface OpenRequest {
  url: string;
  requestId: string;
}

/** The result of `POST /open`. */
export interface OpenedView {
  page: PageInfo;
  type?: TypeInfo;
  /** What the iframe asks the browser to allow. */
  permissions?: McpUiPermissions;
  /** Where the iframe loads the view from, for the next minute. */
  src: string;
}

export interface OperationsContext {
  origin: string;
  store: Store;
  tickets: Tickets;
  now: () => number;
  openPage: Opening;
  visitorOf: (request: Request) => Promise<Visitor>;
}

const OpenSchema: v.GenericSchema<unknown, OpenRequest> = v.object({ url: v.string(), requestId: v.string() });

const HostSchema = v.object({ operation: v.string(), input: v.optional(v.unknown()), requestId: v.string() });

const ViewSchema = v.object({ method: v.string(), params: v.optional(v.unknown()), url: v.string(), requestId: v.string() });

const TICKET_MS = 60_000;

const opens = ({ origin, tickets, now, openPage, visitorOf }: OperationsContext): Route["answer"] =>
  browserPost(OpenSchema, async ({ url, requestId }, request) => {
    const visitor = await visitorOf(request);
    const { answer, opened } = await openPage({ url, visitor, requestId });
    if (opened === undefined) return Response.json(answer);
    const { page, type, view } = opened;
    const ticket = tickets.seal(page.pageId, { url, visitor, version: page.version, exp: now() + TICKET_MS });
    const src = `${frameOrigin(origin, page.pageId)}/frame/${ticket}`;
    return Response.json({ kind: "result", result: { page, type, permissions: view.permissions, src } });
  });

/** What the shell asks for the viewer, by path. */
export const operationsOf = (context: OperationsContext): Record<"open" | "host" | "view", Route["answer"]> => {
  const { store, visitorOf } = context;
  return {
    open: opens(context),
    host: browserPost(HostSchema, async ({ operation, input, requestId }, request) =>
      Response.json(await store.host({ operation, input, requestId, principal: await visitorOf(request) })),
    ),
    view: browserPost(ViewSchema, async ({ method, params, url, requestId }, request) =>
      Response.json(await store.view({ method, params, url, requestId, principal: await visitorOf(request) })),
    ),
  };
};
