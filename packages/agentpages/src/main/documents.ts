import type { Capability } from "@agentpages/protocol";
import type { Visitor } from "@agentpages/server";
import { htmlDocument } from "../http/html.js";
import type { PathRoute } from "../http/site.js";

/** The browser code of the shell and of the sign-in page. */
export interface Assets {
  shellJs: string;
  shellCss: string;
  signinJs: string;
}

/** The shell around a view. It reads which page to open from its own address. */
export const shellPage = (capability: Capability, visitor: Visitor): string =>
  htmlDocument({
    title: "agentpages",
    root: ` data-visitor="${visitor.kind}"`,
    head: '<link rel="stylesheet" href="/assets/shell.css">',
    body: `<script type="application/json" id="deployment">${JSON.stringify({ capability })}</script><script type="module" src="/assets/shell.js"></script>`,
  });

const asset = (path: RegExp, { type, text }: { type: string; text: string }): PathRoute => ({
  name: "asset",
  method: "GET",
  path,
  answer: () => new Response(text, { headers: { "content-type": `${type}; charset=utf-8` } }),
});

export const assetRoutes = ({ shellJs, shellCss, signinJs }: Assets): PathRoute[] => [
  asset(/^\/assets\/shell\.js$/u, { type: "text/javascript", text: shellJs }),
  asset(/^\/assets\/shell\.css$/u, { type: "text/css", text: shellCss }),
  asset(/^\/assets\/signin\.js$/u, { type: "text/javascript", text: signinJs }),
];
