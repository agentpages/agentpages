import type { DocAnchor } from "../documents/types.js";
import type { Reaction, Thread } from "./types.js";

export interface CommentsStartParams {
  opId: string;
  pageId: string;
  body: string;
  quote?: string;
  /** The tab that `anchor` is in. Without it, the first. */
  tab?: string;
  anchor?: DocAnchor;
}

export interface CommentsListParams {
  pageId: string;
  status?: Thread["status"];
  to?: "agent";
  since?: number;
  cursor?: string;
  limit?: number;
}

export interface CommentsListResult {
  threads: Thread[];
  /** The `comments` of the page's heads: send it as `since` to get what changes next. */
  seq: number;
  nextCursor?: string;
}

/** A change of one thread of a page. */
export interface ThreadNamed {
  opId: string;
  pageId: string;
  threadId: string;
}

export interface CommentsReplyParams extends ThreadNamed {
  body: string;
}

export interface CommentsReactParams extends ThreadNamed {
  entryId: string;
  emoji: Reaction["emoji"];
}

export interface CommentsTools {
  comments_start: { params: CommentsStartParams; result: Thread };
  comments_list: { params: CommentsListParams; result: CommentsListResult };
  comments_reply: { params: CommentsReplyParams; result: Thread };
  comments_resolve: { params: ThreadNamed; result: Thread };
  comments_reopen: { params: ThreadNamed; result: Thread };
  comments_react: { params: CommentsReactParams; result: Thread };
}
