import { NEED, type Need, permits } from "../access/permits.js";
import type { Principal } from "../access/principal.js";
import { type FindTarget, ok, type Outcome, refuse, type TargetLookup } from "../pipeline/index.js";
import type { ViewerAccess } from "@agentpages/protocol";
import type { Key, Value } from "@agentpages/storage";
import { goneKey, metaKey } from "./keys.js";
import { type Page, pageOf } from "./records.js";
import { pageIdIn } from "./url.js";

interface PageId {
  pageId: string;
}

interface Entry<T> {
  need: Need;
  /** The page link the request presents. */
  link?: string;
  /** What the request finds where no page is. */
  absent: () => Outcome<T>;
}

const missing = (): Outcome<never> => refuse({ error: "NotFound", message: "The page does not exist." });

const none = (): Outcome<null> => ok(null);

interface Arriving<T> extends Entry<T> {
  principal: Principal;
}

/** A page as it is stored, for a caller who has the access the operation needs. */
const admitted = <T = never>(stored: Value | undefined, { absent, ...asked }: Arriving<T>): Outcome<Page | T> => {
  if (stored === undefined) return absent();
  const page = pageOf(stored);
  return permits({ ...asked, page: { ...page.info, owner: page.owner } })
    ? ok(page)
    : refuse({ error: "Forbidden", message: `The caller has no ${asked.need} access to the page.` });
};

/** A page as it is stored, for a caller who presents `link` and may read the page. */
export const readPage = (stored: Value | undefined, asked: { principal: Principal; link: string }): Outcome<Page> =>
  admitted(stored, { ...asked, need: NEED.read, absent: missing });

/** The page with this `pageId` as `find` reads it, under no lock: no writer waits for it. */
export const unlocked = <P, T, Who extends Principal>(pageId: string, find: TargetLookup<P, T, Who>["find"]): TargetLookup<P, T, Who> => ({ names: { pageId }, locks: [], find });

/** What a viewer who presents `link`, and may read the page, may do to it. */
export const accessTo = (page: Page, asked: { principal: Principal; link: string }): ViewerAccess =>
  permits({ ...asked, need: NEED.write, page: { ...page.info, owner: page.owner } }) ? "write" : "read";

/** What `url` names in this Store, as `at` finds it by its `pageId`. Nothing when it names no page that could exist. */
const namedBy =
  <P, T, Who extends Principal>(url: string, at: (pageId: string) => TargetLookup<P, T, Who>): FindTarget<P, T, Who> =>
  (_, { baseUrl }) => {
    const pageId = pageIdIn(url, baseUrl);
    return pageId === undefined ? undefined : at(pageId);
  };

/** What the `url` of a request names in this Store, as `at` finds it by its `pageId` for whoever presents the `url`. */
export const linked =
  <P extends { url: string }, T, Who extends Principal>(at: (pageId: string, url: string) => TargetLookup<P, T, Who>): FindTarget<P, T, Who> =>
  (params, deps) =>
    namedBy<P, T, Who>(params.url, (pageId) => at(pageId, params.url))(params, deps);

/** The page with this `pageId`, for a caller who has the access the operation needs. */
const pageAt = <P, T = never>(pageId: string, entry: Entry<T>): TargetLookup<P, Page | T, Principal> => ({
  names: { pageId },
  locks: [metaKey(pageId)],
  find: async ({ principal }, tx) => admitted(await tx.get(metaKey(pageId)), { ...entry, principal }),
});

/** A page that must exist. */
export const existingPage =
  <P extends PageId>(need: Need): FindTarget<P, Page> =>
  ({ pageId }) =>
    pageAt(pageId, { need, absent: missing });

/** A page that must exist, for a caller who may read it. */
export const readablePage = <P extends PageId>(): FindTarget<P, Page> => existingPage<P>(NEED.read);

/** The page a view shows: the one the link its host holds names, for a viewer who presents that link. */
export const shownPage =
  (url: string) =>
  <P>(need: Need): FindTarget<P, Page> =>
    namedBy(url, (pageId) => pageAt(pageId, { need, link: url, absent: missing }));

/** The page a `url` of this Store names, for a caller who presents that `url`. */
export const linkedPage =
  <P extends { url: string }>(need: Need): FindTarget<P, Page> =>
  (params, deps) =>
    shownPage(params.url)<P>(need)(params, deps);

/** The page of `pages_delete`, which may be gone already. */
export const removablePage =
  <P extends PageId>(): FindTarget<P, Page | null> =>
  ({ pageId }) =>
    pageAt(pageId, { need: NEED.owner, absent: none });

/**
 * The page of `pages_publish`, which the request may create. A deleted `pageId` is never used again, and whatever
 * else the request names, such as the version of a type, must exist too.
 */
export const publishablePage =
  <P extends PageId>(alsoNamed: (params: P) => Key[]): FindTarget<P, Page | null> =>
  (params) => {
    const page = pageAt<P, null>(params.pageId, { need: NEED.owner, absent: none });
    return {
      ...page,
      find: async (request, tx) => {
        const [gone, ...named] = await tx.getMany([goneKey(params.pageId), ...alsoNamed(params)]);
        return gone !== undefined || named.includes(undefined)
          ? refuse({ error: "NotFound", message: "The page was deleted, or the type version it names does not exist." })
          : page.find(request, tx);
      },
    };
  };
