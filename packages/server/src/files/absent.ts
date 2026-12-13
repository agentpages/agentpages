import { insteadOf } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { type Outcome, refuse } from "../pipeline/index.js";
import { type FileOf, infosPrefix } from "./keys.js";

const MOST_SEARCHED = 100;

/** What is told that names a file the page does not have: the files it has. */
export const absentFile = async (tx: Reader, { pageId, id }: FileOf): Promise<Outcome<never>> => {
  const prefix = infosPrefix(pageId);
  const rows = await tx.scan({ prefix, limit: MOST_SEARCHED });
  return refuse({ error: "NotFound", message: `The page has no file ${id}. ${insteadOf(id, rows.map(([key]) => key.slice(prefix.length)))}` });
};
