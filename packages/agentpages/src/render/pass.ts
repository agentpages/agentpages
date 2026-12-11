import type { RenderJob, Visitor } from "@agentpages/server";
import { RENDER_SCHEME } from "@agentpages/shell";
import * as v from "valibot";
import { sealsOf } from "../auth/seal.js";

const PassSchema = v.object({ url: v.string(), version: v.number(), exp: v.number() });

const PASS_MS = 60_000;

const HEADER = new RegExp(`^${RENDER_SCHEME} `, "u");

/** A render the server admitted: of which version of which page, and as whom it asks. */
interface Admission {
  url: string;
  version: number;
  visitor: Extract<Visitor, { kind: "render" }>;
}

/** What lets the browser of one render read one page for a minute, and nothing else. */
export interface Passes {
  passFor(job: Pick<RenderJob, "pageId" | "url" | "version">): string;
  /** Whom a pass admits. Nothing when it is no pass of this server, or over. */
  admit(pass: string): Admission | undefined;
  /** Whom the pass in the headers of a request admits. */
  presented(request: Request): Admission | undefined;
}

interface PassOptions {
  secret: string;
  now: () => number;
}

/** The passes of a server. They have a key of their own: a ticket, which a page can read, is never a pass. */
export const passesUnder = ({ secret, now }: PassOptions): Passes => {
  const seals = sealsOf({ secret, purpose: "pass", schema: PassSchema });
  const admit: Passes["admit"] = (pass) => {
    const [pageId = "", sealed = ""] = pass.split(".");
    const held = seals.unseal(pageId, sealed);
    return held === null || now() > held.exp ? undefined : { url: held.url, version: held.version, visitor: { kind: "render", pageId } };
  };
  return {
    admit,
    passFor: ({ pageId, url, version }) => `${pageId}.${seals.seal(pageId, { url, version, exp: now() + PASS_MS })}`,
    presented: (request) => {
      const header = String(request.headers.get("authorization"));
      return HEADER.test(header) ? admit(header.replace(HEADER, "")) : undefined;
    },
  };
};
