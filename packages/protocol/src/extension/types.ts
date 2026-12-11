import type { Empty } from "../common/types.js";

export interface Limits {
  requestTimeoutMs: number;
  syncIntervalMs: number;
  exportTimeoutMs: number;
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

export interface RenderLimits {
  maxWidth: number;
  maxHeight: number;
  maxDocumentHeight: number;
  settleTimeoutMs: number;
}

/** What a Store or a host advertises under the extension identifier. */
export interface Capability {
  version: string;
  limits: Limits;
  state?: StateLimits;
  identity?: Empty;
  files?: FilesLimits;
  render?: RenderLimits;
  /** A host that shows other pages in frames of a view. A Store never has it. */
  frames?: Empty;
}
