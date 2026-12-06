import { type Answer, type McpUiPermissions, type PageInfo, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { isRecord } from "../records.js";
import type { Notice } from "../types.js";

/** A page the viewer may enter. */
export interface Entrance {
  kind: "page";
  page: PageInfo;
  src: string;
  permissions: McpUiPermissions;
}

/** What an answer to `open` means: a page to show, or what to tell the viewer instead. */
export type Opened = Entrance | { kind: "notice"; notice: Notice };

const FAILED: Opened = { kind: "notice", notice: "failed" };

const readResult = (result: unknown): Opened => {
  if (!isRecord(result)) return FAILED;
  const { page, src, permissions = {} } = result;
  const read = validate(TOOL_SCHEMAS.pages_publish.result, page);
  return read.ok && typeof src === "string" && isRecord(permissions) ? { kind: "page", page: read.value, src, permissions } : FAILED;
};

const readFailure = (error: string): Opened => {
  if (error === "Forbidden") return { kind: "notice", notice: "private" };
  return error === "NotFound" ? { kind: "notice", notice: "not-found" } : FAILED;
};

export const readOpened = (answer: Answer): Opened => {
  if (answer.kind === "result") return readResult(answer.result);
  return answer.kind === "failure" ? readFailure(answer.failure.error) : FAILED;
};
