import type { Heads, HeadsParams } from "@agentpages/protocol";
import type { Key } from "@agentpages/storage";
import type { Visitor } from "../access/principal.js";
import { headKey as commentsHead } from "../comments/keys.js";
import { changesIn } from "../comments/records.js";
import { ok, type TargetLookup } from "../pipeline/index.js";
import { headKey, pageScope, viewerScope } from "../state/keys.js";
import { seqIn } from "../state/records.js";
import { metaKey } from "./keys.js";
import { readPage, unlocked } from "./target.js";

/** Where a page stands, and the lock that every change to it holds. */
export interface PageStanding {
  pageId: string;
  heads: Heads;
  lock: Key;
}

/**
 * Where the page with this `pageId` stands, for a viewer who presents `url` and may read the page. It is one read of
 * the page and its heads, under no lock: a host asks often, and no writer waits for it.
 */
export const standingAt = (pageId: string, url: string): TargetLookup<HeadsParams, PageStanding, Visitor> =>
  unlocked(pageId, async ({ principal }, tx) => {
    const own = principal.kind === "viewer" ? [headKey(viewerScope(pageId, principal.subject))] : [];
    const [meta, comments, seq, ...mine] = await tx.getMany([metaKey(pageId), commentsHead(pageId), headKey(pageScope(pageId)), ...own]);
    const page = readPage(meta, { principal, link: url });
    if (!page.ok) return page;
    const [signedIn] = mine.map((head) => ({ viewerSeq: seqIn(head) }));
    const heads = { version: page.value.info.version, seq: seqIn(seq), ...signedIn, comments: changesIn(comments) };
    return ok({ pageId, heads, lock: metaKey(pageId) });
  });
