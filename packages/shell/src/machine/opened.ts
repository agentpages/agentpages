import { type Answer, type McpUiPermissions, type PageInfo, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { isRecord } from "../records.js";
import type { Notice } from "../types.js";

/** A page the viewer may enter. */
export interface Entrance {
  page: PageInfo;
  src: string;
  permissions: McpUiPermissions;
  signedIn: boolean;
}

/** What an answer to `open` means: a page to show, or what to tell the viewer instead. */
export type Opened = Entrance | Notice;

const SIGNED_IN: ReadonlyMap<unknown, boolean> = new Map([["viewer", true], ["anonymous", false]]);

const readFrame = ({ src, permissions = {}, visitor }: Record<string, unknown>): Omit<Entrance, "page"> | undefined => {
  const signedIn = SIGNED_IN.get(visitor);
  return typeof src === "string" && isRecord(permissions) && signedIn !== undefined ? { src, permissions, signedIn } : undefined;
};

const readResult = (result: unknown): Opened => {
  if (!isRecord(result)) return "failed";
  const page = validate(TOOL_SCHEMAS.pages_publish.result, result.page);
  const frame = readFrame(result);
  return page.ok && frame ? { page: page.value, ...frame } : "failed";
};

const readFailure = (error: string): Notice => {
  if (error === "Forbidden") return "private";
  return error === "NotFound" ? "not-found" : "failed";
};

export const readOpened = (answer: Answer): Opened => {
  if (answer.kind === "result") return readResult(answer.result);
  return answer.kind === "failure" ? readFailure(answer.failure.error) : "failed";
};
