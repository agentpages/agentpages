import type { Reader } from "@agentpages/storage";
import { infosPrefix } from "./keys.js";

/** The id of every file of a page. */
export const fileIdsOf = async (tx: Reader, pageId: string): Promise<string[]> => {
  const prefix = infosPrefix(pageId);
  const rows = await tx.scan({ prefix, limit: Number.MAX_SAFE_INTEGER });
  return rows.map(([key]) => key.slice(prefix.length));
};
