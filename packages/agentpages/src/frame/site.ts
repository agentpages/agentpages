import type { Answer, Failure } from "@agentpages/protocol";
import { htmlResponse } from "../http/html.js";
import { refusal } from "../http/refusal.js";
import { routeIn, type Site } from "../http/site.js";
import type { Opening } from "../open/page.js";
import { IDS } from "../app/ids.js";
import { framePolicy } from "./csp.js";
import { OPENING } from "./opening.js";
import { frameOrigin, pageOfOrigin } from "./origin.js";
import type { Addressing } from "./ticket.js";

export interface FrameContext extends Addressing {
  openPage: Opening;
}

const STATUS: ReadonlyMap<string, number> = new Map([
  ["NotFound", 404],
  ["Forbidden", 403],
]);

const statusOf = (answer: Answer): number => {
  const { failure }: { kind: string; failure?: Failure } = answer;
  const { error }: Partial<Failure> = { ...failure };
  return STATUS.get(String(error)) ?? 503;
};

const CSP = "content-security-policy";

/** The view of a page, for whoever its ticket was made for, as long as they may read the page. */
const view = async ({ origin, tickets, now, openPage }: FrameContext, { pageId, sealed }: { pageId: string; sealed: string }): Promise<Response> => {
  const ticket = tickets.unseal(pageId, sealed);
  if (ticket === null) return refusal(404);
  if (now() > ticket.exp) return refusal(410);
  const { within, ...asked } = ticket;
  const { answer, opened } = await openPage({ ...asked, requestId: IDS.id() });
  if (opened === undefined) return refusal(statusOf(answer));
  if (opened.page.version !== ticket.version) return refusal(409);
  return htmlResponse(opened.view.html, { [CSP]: framePolicy(origin, { csp: opened.view.csp, within }) });
};

/**
 * Whether a browser asks for what it shows in a tab or a window, where a view would have no sandbox.
 *
 * https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Dest
 */
const isForTab = ({ headers }: Request): boolean => headers.get("sec-fetch-dest") === "document";

const FOLDER = "/frame/";

/** What the origin of one page serves: its view and what opens it, and nothing else. It never looks at a proof. */
const frameSite = (context: FrameContext, pageId: string): Site => ({
  headers: {
    [CSP]: framePolicy(context.origin),
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "cross-origin-resource-policy": "same-origin",
    "origin-agent-cluster": "?1",
  },
  route: routeIn(
    [
      {
        name: "opening",
        method: "GET",
        path: /^\/frame$/u,
        answer: (request) => (isForTab(request) ? refusal(403) : htmlResponse(OPENING, { [CSP]: framePolicy(context.origin, { within: frameOrigin(context.origin, "*") }) })),
      },
      {
        name: "frame",
        method: "GET",
        path: /^\/frame\/[A-Za-z0-9_-]+$/u,
        answer: (request) =>
          isForTab(request) ? refusal(403) : view(context, { pageId, sealed: new URL(request.url).pathname.slice(FOLDER.length) }),
      },
    ],
    { name: "frame", answer: () => refusal(404) },
  ),
});

/** What the origin of a URL serves, when it is the frame origin of a page. */
export const frameSites =
  (context: FrameContext) =>
  (requested: URL): Site | undefined => {
    const pageId = pageOfOrigin(context.origin, requested);
    return pageId === undefined ? undefined : frameSite(context, pageId);
  };
