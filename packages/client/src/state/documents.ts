import type { StateListResult } from "@agentpages/protocol";
import type { Requests } from "../requests/ask.js";
import { joined, mapped, succeeded } from "../requests/outcomes.js";
import type { CallResult } from "../requests/types.js";
import type { FollowedState } from "./follow.js";
import type { Follower, Following } from "./types.js";

/** Every page of a collection's list. */
const pagesOf = async (
  requests: Requests,
  params: { scope: Following["scope"]; collection: string; cursor?: string },
): Promise<CallResult<StateListResult[]>> => {
  const page = await requests.ask({ method: "agentpages/state/list", params });
  if (!page.ok || page.value.nextCursor === undefined) return mapped(page, (only) => [only]);
  const rest = await pagesOf(requests, { ...params, cursor: page.value.nextCursor });
  return joined(succeeded([page.value]), rest);
};

/** Collections, as a view follows them: it lists every document of each. */
export const listing = (following: Following, to: Follower): FollowedState => ({
  following,
  to,
  read: async (requests) => {
    const { scope, collections } = following;
    const pages = await Promise.all(collections.map((collection) => pagesOf(requests, { scope, collection })));
    return mapped(pages.reduce(joined), (lists) => ({
      lists,
      reset: () => {
        to.reset(lists.flatMap((listed) => listed.documents), Math.min(...lists.map(({ seq }) => seq)));
      },
    }));
  },
});
