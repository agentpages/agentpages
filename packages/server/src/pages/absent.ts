import { insteadOf, type PageInfo, quoted, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import type { Principal } from "../access/principal.js";
import { type Outcome, parsed, refuse } from "../pipeline/index.js";
import { goneKey, ownedPrefix } from "./keys.js";

const MOST_SEARCHED = 100;
const MOST_SHOWN = 20;

export interface Seeking {
  principal: Principal;
  pageId: string;
}

/** The pages of whoever asks, last changed first. */
const ownPages = async (tx: Reader, { principal }: Seeking): Promise<PageInfo[]> => {
  const { subject = "" }: { kind: string; subject?: string } = principal;
  const rows = await tx.scan({ prefix: ownedPrefix(subject), limit: MOST_SEARCHED, reverse: true });
  return rows.map(([, stored]) => parsed(TOOL_SCHEMAS.pages_publish.result, stored));
};

const line = ({ pageId, version, title }: PageInfo): string => `${pageId} version ${version} ${quoted(title)}`;

/** The pages an agent may have meant, for a refusal. */
export const pagesMeant = async (tx: Reader, seeking: Seeking): Promise<{ hint: string; current?: string }> => {
  const pages = await ownPages(tx, seeking);
  if (pages.length === 0) return { hint: "You have no pages: pages_publish makes one." };
  const alike = insteadOf(seeking.pageId, pages.slice(0, MOST_SHOWN).map(({ pageId }) => pageId));
  const hint = alike.startsWith("Did") ? alike : "current has your pages, last changed first.";
  return { hint, current: pages.slice(0, MOST_SHOWN).map(line).join("\n") };
};

export const isGone = async (tx: Reader, pageId: string): Promise<boolean> => (await tx.get(goneKey(pageId))) !== undefined;

/** What an agent is told that names a page which is not there: whether it was deleted, or else which pages there are. */
export const absentPage = async (tx: Reader, seeking: Seeking): Promise<Outcome<never>> => {
  const { pageId } = seeking;
  if (await isGone(tx, pageId)) return refuse({ error: "NotFound", message: `The page ${pageId} was deleted, with all it had. pages_list has the pages there are.` });
  const { hint, ...current } = await pagesMeant(tx, seeking);
  return refuse({ error: "NotFound", message: `There is no page ${pageId}. ${hint}`, ...current });
};
