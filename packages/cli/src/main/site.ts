import type { Authenticator } from "../auth/authenticator.js";
import { frameOrigin } from "../frame/origin.js";
import { htmlResponse } from "../http/html.js";
import { refusal } from "../http/refusal.js";
import { routeIn, type Site } from "../http/site.js";
import type { Passes } from "../render/pass.js";
import { renderRoute } from "../render/page.js";
import { type Assets, assetRoutes, shellPage } from "./documents.js";
import { mcpAnswer } from "./mcp.js";
import { type OperationsContext, operationsOf } from "./operations.js";

export interface MainContext extends Omit<OperationsContext, "visitorOf"> {
  assets: Assets;
  authenticator: Authenticator;
  passes: Passes;
}

const policy = (origin: string): string =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'self'",
    `frame-src ${frameOrigin(origin, "*")}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");

/** What the main origin serves: MCP for agents, and the shell and what it asks for browsers. */
export const mainSite = ({ assets, authenticator, passes, ...context }: MainContext): Site => {
  const { origin, store } = context;
  const agentOf: Authenticator["agent"] = (request) => authenticator.agent(request);
  const visitorOf: Authenticator["visitor"] = async (request) => passes.presented(request)?.visitor ?? (await authenticator.visitor(request));
  const { open, host, view } = operationsOf({ ...context, visitorOf });
  return {
    headers: {
      "content-security-policy": policy(origin),
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-resource-policy": "same-origin",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
    },
    route: routeIn(
      [
        { name: "mcp", method: "POST", path: /^\/mcp$/u, answer: mcpAnswer({ origin, store, agentOf }) },
        { name: "open", method: "POST", path: /^\/open$/u, answer: open, isPassedOn: true },
        { name: "host", method: "POST", path: /^\/host$/u, answer: host, isPassedOn: true },
        { name: "view", method: "POST", path: /^\/view$/u, answer: view, isPassedOn: true },
        {
          name: "page",
          method: "GET",
          path: /^\/p\/[^/]+\/[^/]+$/u,
          answer: () => htmlResponse(shellPage(store.capability)),
        },
        renderRoute({ ...context, passes }),
        ...assetRoutes(assets),
      ],
      { name: "other", answer: async (request) => (await authenticator.respond(request)) ?? refusal(404) },
    ),
  };
};
