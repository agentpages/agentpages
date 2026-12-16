import type { Store } from "@agentpages/server";
import { IDS } from "../app/ids.js";
import { type Addressing, frameSrc } from "../frame/ticket.js";
import { htmlDocument, htmlResponse } from "../http/html.js";
import { refusal } from "../http/refusal.js";
import type { PathRoute } from "../http/site.js";
import type { Opening } from "../open/page.js";
import type { Passes } from "./pass.js";

export const RENDER_PATH = "/render/";

export interface RenderContext extends Addressing {
  store: Store;
  openPage: Opening;
  passes: Passes;
}

/** The document that frames a page for its picture, for the browser that holds the pass in its address. */
export const renderRoute = ({ store, openPage, passes, ...addressing }: RenderContext): PathRoute => {
  const { presence: _presence, ...capability } = store.capability;
  return {
    name: "render",
    method: "GET",
    path: /^\/render\/[^/]+$/u,
    answer: async (request) => {
      const pass = new URL(request.url).pathname.slice(RENDER_PATH.length);
      const admission = passes.admit(pass);
      if (admission === undefined) return refusal(404);
      const { url, version, part, visitor } = admission;
      const { opened } = await openPage({ url, visitor, requestId: IDS.id() });
      if (opened?.page.version !== version) return refusal(409);
      const src = `${frameSrc(addressing, { page: opened.page, url, visitor })}${part === undefined ? "" : `#${part}`}`;
      return htmlResponse(htmlDocument({ title: "agentpages", script: "render.js", data: { id: "deployment", value: { capability, url, version, src, pass } } }));
    },
  };
};
