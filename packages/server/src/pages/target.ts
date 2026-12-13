import { NEED, type Need, permits } from "../access/permits.js";
import type { Agent, Principal } from "../access/principal.js";
import { type FindTarget, ok, type Outcome, refuse, type TargetLookup } from "../pipeline/index.js";
import type { ViewerAccess } from "@agentpages/protocol";
import type { Reader, Value } from "@agentpages/storage";
import { absentPage, isGone } from "./absent.js";
import { metaKey } from "./keys.js";
import { type Page, pageOf } from "./records.js";
import { pageIdIn } from "./url.js";

interface PageId {
  pageId: string;
}

interface Entry<T, Who extends Principal = Principal> {
  need: Need;
  /** The page link the request presents. */
  link?: string;
  /** What the request finds where no page is. */
  absent: (tx: Reader, seeking: { principal: Who; pageId: string }) => Outcome<T> | Promise<Outcome<T>>;
}

const missing = (): Outcome<never> => refuse({ error: "NotFound", message: "The page does not exist." });

const none = (): Outcome<null> => ok(null);

interface Arriving {
  need: Need;
  link?: string;
  principal: Principal;
}

const forbidden = ({ principal, need }: Arriving): string =>
  principal.kind === "agent" ? "The page is another person's, and only its owner may use it. pages_list has your pages." : `The caller has no ${need} access to the page.`;

/** A page as it is stored, for a caller who has the access the operation needs. */
const admitted = (stored: Value, asked: Arriving): Outcome<Page> => {
  const page = pageOf(stored);
  return permits({ ...asked, page: { ...page.info, owner: page.owner } }) ? ok(page) : refuse({ error: "Forbidden", message: forbidden(asked) });
};

/** A page as it is stored, for a caller who presents `link` and may read the page. */
export const readPage = (stored: Value | undefined, asked: { principal: Principal; link: string }): Outcome<Page> =>
  stored === undefined ? missing() : admitted(stored, { ...asked, need: NEED.read });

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
const pageAt = <P, T = never, Who extends Principal = Principal>(pageId: string, { absent, ...asked }: Entry<T, Who>): TargetLookup<P, Page | T, Who> => ({
  names: { pageId },
  locks: [metaKey(pageId)],
  find: async ({ principal }, tx) => {
    const stored = await tx.get(metaKey(pageId));
    return stored === undefined ? absent(tx, { principal, pageId }) : admitted(stored, { ...asked, principal });
  },
});

/** A page that must exist, for an agent. */
export const existingPage =
  <P extends PageId>(need: Need): FindTarget<P, Page, Agent> =>
  ({ pageId }) =>
    pageAt(pageId, { need, absent: absentPage });

/** A page that must exist, for a caller who may read it. */
export const readablePage = <P extends PageId>(): FindTarget<P, Page, Agent> => existingPage<P>(NEED.read);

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

/** The page of `pages_delete`, which may be deleted already. One that never was is a mistake. */
export const removablePage =
  <P extends PageId>(): FindTarget<P, Page | null, Agent> =>
  ({ pageId }) =>
    pageAt(pageId, { need: NEED.owner, absent: async (tx, seeking) => ((await isGone(tx, pageId)) ? none() : absentPage(tx, seeking)) });

const neverAgain = (): Outcome<never> =>
  refuse({ error: "NotFound", message: `This page was deleted, and its pageId is never used again. For a new page choose another, such as ${crypto.randomUUID()}.` });

/**
 * The page of `pages_publish`, which the request may create. A deleted `pageId` is never used again, and whatever
 * else the request names, such as the version of a type, must exist too.
 */
export const publishablePage =
  <P extends PageId>(alsoNamed: (tx: Reader, params: P) => Promise<Outcome<unknown>>): FindTarget<P, Page | null> =>
  (params) => {
    const page = pageAt<P, null>(params.pageId, { need: NEED.owner, absent: none });
    return {
      ...page,
      find: async (request, tx) => {
        if (await isGone(tx, params.pageId)) return neverAgain();
        const named = await alsoNamed(tx, params);
        return named.ok ? page.find(request, tx) : named;
      },
    };
  };
