import type { Capability } from "@agentpages/protocol";
import { htmlDocument } from "../http/html.js";
import type { PathRoute } from "../http/site.js";

/** The browser code of the shell, of the sign-in page and of the page that a picture is taken of. */
export interface Assets {
  shellJs: string;
  shellCss: string;
  signinJs: string;
  renderJs: string;
}

/** The shell around a view. It reads which page to open from its own address. */
export const shellPage = (capability: Capability): string =>
  htmlDocument({ title: "agentpages", script: "shell.js", data: { id: "deployment", value: { capability } } });

const asset = (path: RegExp, { type, text }: { type: string; text: string }): PathRoute => ({
  name: "asset",
  method: "GET",
  path,
  answer: () => new Response(text, { headers: { "content-type": `${type}; charset=utf-8` } }),
});

export const assetRoutes = ({ shellJs, shellCss, signinJs, renderJs }: Assets): PathRoute[] => [
  asset(/^\/assets\/shell\.js$/u, { type: "text/javascript", text: shellJs }),
  asset(/^\/assets\/shell\.css$/u, { type: "text/css", text: shellCss }),
  asset(/^\/assets\/signin\.js$/u, { type: "text/javascript", text: signinJs }),
  asset(/^\/assets\/render\.js$/u, { type: "text/javascript", text: renderJs }),
];
