import type { PageInfo } from "@agentpages/protocol";
import type { Principal } from "./principal.js";

/** What an operation needs of a page. An owner's operations need `owner`. */
export const NEED = { read: "read", write: "write", owner: "owner" } as const;

export type Need = keyof typeof NEED;

export interface Permit {
  principal: Principal;
  page: { pageId: string; owner: string; access: PageInfo["access"]; url: string };
  need: Need;
  /** The page link the request presents. Whoever presents the page's current `url` is a link holder. */
  link?: string;
}

const linkGrants = ({ page: { access }, need }: Permit): boolean =>
  access !== "private" && (need === NEED.read || (need === NEED.write && access === "link-write"));

/** The access table of section 5.1 of the spec. A render reads its page, whatever the access of the page, and others as anyone with their link does. */
export const permits = (permit: Permit): boolean => {
  const { principal, page, need, link } = permit;
  const { subject }: { kind: string; subject?: string } = principal;
  if (principal.kind === "render" && need !== NEED.read) return false;
  if (principal.kind === "render" && principal.pageId === page.pageId) return true;
  if (principal.kind === "agent") return subject === page.owner;
  if (subject === page.owner) return need !== NEED.owner;
  return link === page.url && linkGrants(permit);
};
