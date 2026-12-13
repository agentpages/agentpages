import type { ViewerAccess } from "../extension/types.js";
import type { PageInfo } from "../pages/types.js";
import type { Here } from "../presence/types.js";
import type { TypeContent, TypeInfo } from "../types/types.js";

/** Where a page stands. A host compares each number with the one it saw last to learn what changed. */
export interface Heads {
  version: number;
  seq: number;
  viewerSeq?: number;
  comments: number;
}

/** What a Store answers a host that asks for the heads of a page. */
export interface HeadsResult extends Heads {
  /** Present when the host asked for it and the Store has the feature `presence`. */
  here?: Here;
}

/** What a host needs to show a page: the page, what to render, the type of a typed page, and what the viewer may do. */
export interface Opened {
  page: PageInfo;
  view: TypeContent;
  type?: TypeInfo;
  viewerAccess: ViewerAccess;
}
