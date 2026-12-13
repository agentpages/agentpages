import { type Empty, HOST_OPERATION_SCHEMAS, type PresenceLimits, presenceProblem, type SetParams } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import { metaKey } from "../pages/keys.js";
import { linked, readPage, unlocked } from "../pages/target.js";
import { type Context, type Handler, ok, type Outcome, quietly, refuse, slowQuery, type TargetLookup } from "../pipeline/index.js";

type Setting = Context<SetParams, string, Visitor>;

/** Who has no name in the threads of the page either (PRESENCE-9). */
const GUEST = "Guest";

/** The page with this `pageId`, for a viewer who presents `url` and may read the page. It is one read, under no lock. */
const seenAt = (pageId: string, url: string): TargetLookup<SetParams, string, Visitor> =>
  unlocked(pageId, async ({ principal }, tx) => {
    const page = readPage(await tx.get(metaKey(pageId)), { principal, link: url });
    if (!page.ok) return page;
    return principal.kind === "render" ? refuse({ error: "Forbidden", message: "A render has no presence." }) : ok(pageId);
  });

const show = async ({ deps: { actors, presences }, principal, params: { viewId, data }, target: pageId }: Setting, { maxViews }: PresenceLimits): Promise<Outcome<Empty>> => {
  const seat = { pageId, key: await actors.keyOf({ pageId, viewId }) };
  const viewer = await actors.viewerOf({ principal, pageId });
  const { others, isSet } = presences.read(seat);
  if (!isSet && others.length >= maxViews) return refuse({ error: "LimitExceeded", message: `${others.length} views of the page are present, and maxViews is ${maxViews}.` });
  const leave = presences.stay(seat);
  presences.set(seat, { name: viewer?.name ?? GUEST, data });
  leave();
  return quietly({});
};

/** The host operations of a Store that advertises `presence` with these limits. */
export const presenceOperations = (limits: PresenceLimits): { readonly presence_set: Handler<SetParams, Empty, Visitor> } => ({
  presence_set: slowQuery<SetParams, string, Setting, Empty, Visitor>(HOST_OPERATION_SCHEMAS.presence_set, {
    target: linked(seenAt),
    limits: ({ data }) => presenceProblem({ data, limits }),
    run: (setting) => Promise.resolve(ok(setting)),
    after: (setting) => show(setting, limits),
  }),
});
