import type { Empty } from "../common/types.js";

export interface Limits {
  requestTimeoutMs: number;
  /** How long the Store holds a `pages_heads` at most. */
  maxWaitMs: number;
  syncIntervalMs: number;
  maxHtmlBytes: number;
  maxSchemaBytes: number;
  opRetentionSeconds: number;
  commitRetentionSeconds: number;
  maxThreadEntries: number;
  maxRequestBytes: number;
}

export interface StateLimits {
  maxDocumentBytes: number;
  maxUpdateBytes: number;
  maxLiveBytes: number;
  maxOpsPerCommit: number;
  liveChanges: boolean;
  models: string[];
}

export interface FilesLimits {
  maxFileBytes: number;
}

export interface PresenceLimits {
  /** The largest `data` a view may set, as UTF-8 JSON. */
  maxDataBytes: number;
  /** How many views of one page can be present. */
  maxViews: number;
}

export interface RenderLimits {
  maxWidth: number;
  maxHeight: number;
  settleTimeoutMs: number;
}

/** What a viewer may do to a page: only read it, or write it too. */
export type ViewerAccess = "read" | "write";

/** What a Store advertises under the extension identifier. */
export interface Capability {
  version: string;
  limits: Limits;
  state?: StateLimits;
  identity?: Empty;
  files?: FilesLimits;
  presence?: PresenceLimits;
  render?: RenderLimits;
  /** A host that shows other pages in frames of a view. A Store never has it. */
  frames?: Empty;
}
