import type { Cancel, Commit, StateListResult } from "@agentpages/protocol";
import type { CallPage } from "../page/call.js";
import { type Asking, createRequests, type Requests } from "../requests/ask.js";
import { joined, MALFORMED, mapped, succeeded } from "../requests/outcomes.js";
import type { CallResult, Fault } from "../requests/types.js";
import { type Copy, emptyCopy, offer, relist } from "./copy.js";
import type { Follower, Following } from "./types.js";

export interface Syncing {
  asking: Asking;
  call: CallPage;
  /** Whether the host sends every commit (STATE-21). */
  hearsCommits: boolean;
  /** Whether an `opId` is of a commit this client made. */
  isOwn: (opId: string) => boolean;
}

export interface Follow {
  following: Following;
  /** Takes a commit the host sent or the view made (STATE-22). */
  offer: (commit: Commit) => void;
  /** Sends nothing more, arms no timer and tells the follower nothing more. */
  stop: () => void;
}

/** One followed set of collections: what the view has of it and what it is doing about it. */
interface Run extends Syncing {
  /** The follower's own requests, so that stopping it ends them and no others. */
  requests: Requests;
  following: Following;
  to: Follower;
  copy: Copy;
  listed: boolean;
  /** How many syncs were asked for since the running one began, itself included. */
  wanted: number;
  cancel: Cancel;
}

const SILENT: Follower = { reset: () => {}, apply: () => {}, current: () => {} };

const isResync = (fault: Fault | undefined): boolean =>
  fault?.kind === "failure" && fault.failure.error === "ResyncRequired";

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

/** Applies a commit when it is the next one. Returns whether commits before it are missing (STATE-22). */
const take = (run: Run, commit: Commit): boolean => {
  const { gap, next } = offer(run.copy, commit);
  if (next !== undefined) {
    run.call(() => {
      run.to.apply(next, run.isOwn(next.opId));
    });
  }
  return gap;
};

/** Lists every followed collection and replaces the copy (REL-14, REL-16). Returns what stopped it, if anything. */
const list = async (run: Run): Promise<Fault | undefined> => {
  const { scope, collections } = run.following;
  const pages = await Promise.all(collections.map((collection) => pagesOf(run.requests, { scope, collection })));
  const lists = pages.reduce(joined);
  if (!lists.ok) return lists.fault;
  relist(run.copy, lists.value);
  run.listed = true;
  run.call(() => {
    run.to.reset(lists.value.flatMap((listed) => listed.documents));
  });
  return undefined;
};

/**
 * Asks for the commits after the last applied one until none is left (REL-15). Returns what stopped it, if anything:
 * an answer that leaves the view behind without a commit to apply is not of the protocol.
 */
const catchUp = async (run: Run): Promise<Fault | undefined> => {
  const since = run.copy.applied;
  const params = { scope: run.following.scope, since };
  const answer = await run.requests.ask({ method: "agentpages/state/commits", params });
  if (!answer.ok) return answer.fault;
  answer.value.commits.forEach((commit) => {
    take(run, commit);
  });
  if (run.copy.applied >= answer.value.seq) return undefined;
  return run.copy.applied > since ? catchUp(run) : MALFORMED;
};

/** Lists if the view has no copy, then catches up. On `ResyncRequired` the copy is given up (REL-16). */
const pass = async (run: Run): Promise<Fault | undefined> => {
  const fault = (run.listed ? undefined : await list(run)) ?? (await catchUp(run));
  run.listed &&= !isResync(fault);
  return fault;
};

const disarm = (run: Run): void => {
  run.cancel();
  run.cancel = () => {};
};

/** Syncs again `syncIntervalMs` from now, unless another sync begins before. */
const arm = (run: Run): void => {
  disarm(run);
  run.cancel = run.asking.timers.after(run.asking.limits.syncIntervalMs, () => {
    run.cancel = () => {};
    void sync(run);
  });
};

/** One sync at a time, and the next `syncIntervalMs` later. After one that succeeded, a view that hears of each commit needs no next one (REL-15). A sync asked for during another runs right after it. */
const sync = async (run: Run): Promise<void> => {
  arm(run);
  run.wanted += 1;
  if (run.wanted > 1) return;
  const first = await pass(run);
  const fault = isResync(first) ? await pass(run) : first;
  if (fault === undefined && run.hearsCommits) disarm(run);
  run.call(() => {
    run.to.current(fault === undefined);
  });
  const again = run.wanted > 1;
  run.wanted = 0;
  if (again) void sync(run);
};

export const follow = (syncing: Syncing, { following, to }: { following: Following; to: Follower }): Follow => {
  const requests = createRequests(syncing.asking);
  const copy = emptyCopy(following.collections);
  const run: Run = { ...syncing, requests, following, to, copy, listed: false, wanted: 0, cancel: () => {} };
  void sync(run);
  return {
    following,
    offer: (commit) => {
      if (run.listed && take(run, commit)) void sync(run);
    },
    stop: () => {
      disarm(run);
      run.wanted = 0;
      run.requests.close();
      run.to = SILENT;
    },
  };
};
