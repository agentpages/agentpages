import { insteadOf, quoted, type Thread, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { type Outcome, parsed, refuse } from "../pipeline/index.js";
import { type Spot, threadsPrefix } from "./keys.js";

const MOST_SHOWN = 20;

const line = ({ id, status, entries }: Thread): string => [id, status, ...entries.slice(0, 1).map(({ body }) => quoted(body))].join(" ");

/** What is told that names a thread the page does not have: the newest it has, each with how it starts. */
export const absentThread = async (tx: Reader, { pageId, id }: Pick<Spot, "pageId" | "id">): Promise<Outcome<never>> => {
  const rows = await tx.scan({ prefix: threadsPrefix(pageId), limit: MOST_SHOWN, reverse: true });
  const threads = rows.map(([, stored]) => parsed(TOOL_SCHEMAS.comments_reply.result, stored));
  const message = `The page has no thread ${id}. ${insteadOf(id, threads.map((thread) => thread.id))}`;
  return refuse({ error: "NotFound", message, ...(threads.length > 0 && { current: threads.map(line).join("\n") }) });
};
