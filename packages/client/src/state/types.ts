import type {
  Cancel,
  Commit,
  Document,
  Op,
  Paging,
  Scope,
  StateGetParams,
  StateHistoryResult,
  StateLimits,
  StateListParams,
  StateListResult,
} from "@agentpages/protocol";
import type { CallResult } from "../requests/types.js";

/** What a page gives `follow` to keep its copy of some collections equal to the Store's. What a callback throws is reported, and changes nothing. */
export interface Follower {
  /** Every followed document, after the first list and after a resync (REL-16), with the `seq` that the commits go on from. Replaces the page's copy. */
  reset(documents: Document[], seq: number): void;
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
  /** Whether the list brings the state of each live document (LIVE-14). */
  states?: boolean;
}

/** What a page gives `follow` to keep its copy of a live document equal to the Store's. What a callback throws is reported, and changes nothing. */
export interface LiveFollower {
  /** The document as it is, after the first read, after a resync and after a delete. Null when there is none. Replaces the page's copy. */
  reset(state: Uint8Array | null): void;
  /** What one revision changed, to merge into the copy: each one once, in order, the page's own included. */
  merge(update: Uint8Array): void;
  /** As of `Follower`. */
  current(current: boolean): void;
}

/** One live document of the page scope (section 4.2). */
export interface LiveHandle {
  /** Reads the document, then follows its updates until cancelled. */
  follow(to: LiveFollower): Cancel;
  /** Queues an update behind earlier commits (REL-18). The update comes back to the followers as the Store saved it. */
  merge(update: Uint8Array): Promise<CallResult<Commit>>;
  /** The revisions of the document, newest first. */
  history(paging: Paging): Promise<CallResult<StateHistoryResult>>;
  /** The state a revision left the document in, or the one it has now. */
  at(revision?: number): Promise<CallResult<Uint8Array | null>>;
}

export interface State {
  /** What the host advertises of the state. */
  readonly limits: StateLimits;
  get(params: StateGetParams): Promise<CallResult<Document | null>>;
  list(params: StateListParams): Promise<CallResult<StateListResult>>;
  /** Queues a commit behind earlier ones (REL-18). The client chooses the `opId`. */
  commit(commit: { scope: Scope; ops: Op[] }): Promise<CallResult<Commit>>;
  /** Calls `listen` now and on every change with the number of unsent commits, and whether none of them went without an answer (REL-21). */
  watchUnsent(listen: (unsent: number, answered: boolean) => void): Cancel;
  /** Lists `collections`, then follows their commits until cancelled. */
  follow(following: Following, to: Follower): Cancel;
  /** A live document, whether or not it exists yet. */
  live(document: { collection: string; id: string }): LiveHandle;
}
