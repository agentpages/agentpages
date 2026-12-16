import { type Answer, HOST_OPERATION_SCHEMAS, type McpUiPermissions, type PageInfo, validate, type ViewerAccess } from "@agentpages/protocol";
import { isRecord } from "../records.js";
import type { Notice } from "../types.js";

/** A page the viewer may enter. */
export interface Entrance {
  page: PageInfo;
  src: string;
  permissions: McpUiPermissions;
  /** What the viewer may do to the page. */
  access: ViewerAccess;
  signedIn: boolean;
}

/** What an answer to `open` means: a page to show, or what to tell the viewer instead. */
export type OpenResult = Entrance | Notice;

/** Whom a page is opened for, and whether they are signed in. A render opens the pages that its page shows in frames. */
const SIGNED_IN: ReadonlyMap<unknown, boolean> = new Map([["viewer", true], ["anonymous", false], ["render", false]]);

const WEB: ReadonlySet<string> = new Set(["http:", "https:"]);

/** Whether a frame may be at an address: on the web, and not where the shell is, whose session it could take. */
const isForFrames = (address: string, shell: string): boolean => {
  if (!URL.canParse(address)) return false;
  const { protocol, origin } = new URL(address);
  return WEB.has(protocol) && origin !== new URL(shell).origin;
};

/** The result is an `Opened` of the protocol whose view has its address in place of its HTML. */
const readResult = (result: unknown, url: string): OpenResult => {
  if (!isRecord(result)) return "failed";
  const read = validate(HOST_OPERATION_SCHEMAS.pages_open.result, { ...result, view: { ...result, html: result.src } });
  const signedIn = SIGNED_IN.get(result.visitor);
  if (!read.ok || signedIn === undefined) return "failed";
  const { page, viewerAccess: access, view: { html: src, permissions = {} } } = read.value;
  return isForFrames(src, url) ? { page, src, permissions, access, signedIn } : "failed";
};

const readFailure = (error: string): Notice => {
  if (error === "Forbidden") return "private";
  return error === "NotFound" ? "not-found" : "failed";
};

/** Reads an answer for a shell at `url`. */
export const readOpened = (answer: Answer, url: string): OpenResult => {
  if (answer.kind === "result") return readResult(answer.result, url);
  return answer.kind === "failure" ? readFailure(answer.failure.error) : "failed";
};
