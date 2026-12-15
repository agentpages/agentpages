import type { RenderJob, Visitor } from "@agentpages/server";
import { RENDER_SCHEME } from "@agentpages/shell";
import * as v from "valibot";
import { sealsOf } from "../auth/seal.js";

const PassSchema = v.object({ url: v.string(), version: v.number(), part: v.exactOptional(v.string()), exp: v.number() });

const PASS_MS = 60_000;

/** How many characters a `pageId` has. The seal comes after it and a dot. */
const PAGE_ID_LENGTH = 36;

const SCHEME = `${RENDER_SCHEME} `;

/** A render the server admitted: of which version of which page, and as whom it asks. */
interface Admission {
  url: string;
  version: number;
  /** The part of the page to open. */
  part?: string;
  visitor: Extract<Visitor, { kind: "render" }>;
}

/** What lets the browser of one render read one page for a minute, and nothing else. */
export interface Passes {
  passFor(job: Pick<RenderJob, "pageId" | "url" | "version" | "print">): string;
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
    const pageId = pass.slice(0, PAGE_ID_LENGTH);
    const held = seals.unseal(pageId, pass.slice(PAGE_ID_LENGTH + 1));
    return held === null || now() > held.exp ? undefined : { url: held.url, version: held.version, ...(held.part === undefined ? {} : { part: held.part }), visitor: { kind: "render", pageId } };
  };
  return {
    admit,
    passFor: ({ pageId, url, version, print }) => `${pageId}.${seals.seal(pageId, { url, version, ...print, exp: now() + PASS_MS })}`,
    presented: (request) => {
      const header = String(request.headers.get("authorization"));
      return header.startsWith(SCHEME) ? admit(header.slice(SCHEME.length)) : undefined;
    },
  };
};
