import type { Mounted } from "@agentpages/host";
import { httpLink } from "../link/http.js";
import { readDeployment } from "./deployment.js";
import { embedOn } from "./frame.js";
import { maker } from "./make.js";

/** The scheme of the `Authorization` header that carries the pass of a render. */
export const RENDER_SCHEME = "Render";

const nothing = (): void => {};

/**
 * Fills the document the server sent with one page, for a picture of it: the same frame as in the shell, with nothing
 * around it, and no downloads. The element `deployment` holds the capability of the Store, the `url`, the `version` and the `src` of the page,
 * and the `pass` that proves it is a render. Of what it returns, `inspect` shows parts of the page alone, and `print` lays it out for a file.
 */
export const mountRender = (document: Document): Pick<Mounted, "inspect" | "print"> => {
  const { capability, held } = readDeployment(document);
  const { origin } = document.location;
  const url = String(held.url);
  const authorized: typeof fetch = (address, init) => {
    const { headers, ...rest } = { ...init };
    const all = new Headers(headers);
    all.set("authorization", `${RENDER_SCHEME} ${String(held.pass)}`);
    return fetch(address, { ...rest, headers: all });
  };
  const link = httpLink({ fetch: authorized, origin, session: undefined, timeoutMs: capability.limits.requestTimeoutMs, onReach: nothing, onSignedOut: nothing });
  const make = maker(document);
  const stage = make("main", {});
  document.body.append(stage);
  return embedOn(make, { element: stage, link, url, viewId: crypto.randomUUID(), capability, downloads: false, id: () => crypto.randomUUID() })({ src: String(held.src), title: "Page", version: Number(held.version), permissions: {}, access: "read" }, nothing);
};
