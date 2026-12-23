import type { Empty, JsonObject } from "../common/types.js";
import type { CommentsTools } from "../comments/tools.js";
import type { Heads, HeadsResult, Opened } from "./types.js";

/** The `url` a viewer presented. */
export interface Presented {
  url: string;
}

/** The view a host asks for. */
export interface Watched {
  /** The UUID the host chose for the view. No other host and no view learns it. */
  viewId: string;
}

export interface HereParams extends Watched {
  /** The `mark` of the last answer. */
  mark?: string;
}

export interface HeadsParams extends Presented {
  /** The heads the host had last. While the page is at them the Store holds the request. */
  after?: Heads;
  /** How long the Store may hold the request. */
  waitMs?: number;
  /** Asks who else is here. */
  here?: HereParams;
}

export interface SetParams extends Presented, Watched {
  data: JsonObject;
}

/** A comments tool as a host runs it for a viewer: the presented `url` in place of `pageId`. */
export interface ForViewer<T extends keyof CommentsTools> {
  params: Omit<CommentsTools[T]["params"], "pageId"> & Presented;
  result: CommentsTools[T]["result"];
}

/** A comment of a viewer, which may send its thread to the agent. */
interface Sending<T extends "comments_start" | "comments_reply"> {
  params: ForViewer<T>["params"] & { to?: "agent" };
  result: ForViewer<T>["result"];
}

/** What a host asks of its Store for a viewer. These are not MCP tools. */
export interface HostOperations {
  pages_open: { params: Presented; result: Opened };
  pages_heads: { params: HeadsParams; result: HeadsResult };
  presence_set: { params: SetParams; result: Empty };
  comments_start: Sending<"comments_start">;
  comments_reply: Sending<"comments_reply">;
  comments_list: ForViewer<"comments_list">;
  comments_resolve: ForViewer<"comments_resolve">;
  comments_reopen: ForViewer<"comments_reopen">;
  comments_react: ForViewer<"comments_react">;
}
