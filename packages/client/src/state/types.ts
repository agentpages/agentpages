import type {
  Cancel,
  Commit,
  Document,
  Op,
  Scope,
  StateGetParams,
  StateListParams,
  StateListResult,
} from "@agentpages/protocol";
import type { CallResult } from "../requests/types.js";

/** What a page gives `follow` to keep its copy of some collections equal to the Store's. What a callback throws is reported, and changes nothing. */
export interface Follower {
  /** Every followed document, after the first list and after a resync (REL-16). Replaces the page's copy. */
  reset(documents: Document[]): void;
  /**
   * One commit, once, in `seq` order (STATE-22). `changes` holds only followed collections and unseen revisions.
   * `isOwn` says whether this client made it.
   */
  apply(commit: Commit, isOwn: boolean): void;
  /** Called after every sync: false from an interruption until `commits` next succeeds (REL-15), and once when the view is torn down. */
  current(current: boolean): void;
}

export interface Following {
  scope: Scope;
  collections: [string, ...string[]];
}

export interface State {
  get(params: StateGetParams): Promise<CallResult<Document | null>>;
  list(params: StateListParams): Promise<CallResult<StateListResult>>;
  /** Queues a commit behind earlier ones (REL-18). The client chooses the `opId`. */
  commit(commit: { scope: Scope; ops: Op[] }): Promise<CallResult<Commit>>;
  /** Calls `listen` now and on every change with the number of unsent commits (REL-21). */
  watchUnsent(listen: (unsent: number) => void): Cancel;
  /** Lists `collections`, then follows their commits until cancelled. */
  follow(following: Following, to: Follower): Cancel;
}
