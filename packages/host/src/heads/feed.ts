import type { Committed, Heads, MethodName, Scope } from "@agentpages/protocol";
import type { Chain } from "../chain.js";
import type { HostPorts, Serving } from "../types.js";
import { type Fetched, fetchedOf, isSame, type Position, positionsOf } from "./step.js";

const COMMITS: MethodName = "agentpages/state/commits";

/** What the poll needs of the view it serves. */
export interface Followed {
  /** Whether the view may be sent commits now. */
  live(): boolean;
  send(committed: Committed): void;
}

/** What was passed on of the heads of a page. */
export interface Feed {
  /** The last heads, once all they tell of was passed on. */
  passed(): Heads | undefined;
  /** Passes on what the heads tell of, unless `chain` is stopped. Returns whether more is passed on than before, with nothing left. */
  take(heads: Heads, chain: Chain): Promise<boolean>;
}

interface Seen {
  heads?: Heads;
  /** The `seq` of the last commit of each scope that the view was sent. */
  sent: Map<Scope, number>;
}

export const createFeed = ([serving, ports]: [Serving, HostPorts], view: Followed): Feed => {
  const { url, link, on, capability } = serving;
  const seen: Seen = { sent: new Map() };
  const fetch = async (position: Position): Promise<Fetched> => {
    const { scope, since, head } = position;
    if (head <= since || !view.live()) return { commits: [], cursor: since };
    const params = { scope, since };
    return fetchedOf(position, await link.view({ method: COMMITS, params, url, requestId: ports.id() }));
  };
  const pump = async (position: Position, chain: Chain): Promise<void> => {
    const { commits, cursor } = await fetch(position);
    if (chain.stopped()) return;
    commits.forEach((commit) => {
      view.send({ scope: position.scope, commit });
    });
    seen.sent.set(position.scope, cursor);
    if (cursor > position.since) await pump({ ...position, since: cursor }, chain);
  };
  const lacks = (heads: Heads): boolean => capability.state?.liveChanges === true && positionsOf(heads, seen.sent).some(({ head, since }) => head > since);
  const passed = (): Heads | undefined => (seen.heads === undefined || lacks(seen.heads) ? undefined : seen.heads);
  return {
    passed,
    take: async (heads, chain) => {
      const [before, had] = [seen.heads, passed()];
      seen.heads = heads;
      if (before?.comments !== heads.comments) on({ kind: "comments", comments: heads.comments });
      await Promise.all(positionsOf(heads, seen.sent).map((position) => pump(position, chain)));
      return !isSame(had, heads) && passed() !== undefined;
    },
  };
};
