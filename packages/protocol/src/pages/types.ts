import type { Empty } from "../common/types.js";

/** The MCP Apps `_meta.ui.csp` object. */
export interface McpUiCsp {
  connectDomains?: string[];
  resourceDomains?: string[];
  frameDomains?: string[];
  baseUriDomains?: string[];
}

/** The MCP Apps `_meta.ui.permissions` object, and `fullscreen`. */
export interface McpUiPermissions {
  camera?: Empty;
  microphone?: Empty;
  geolocation?: Empty;
  clipboardWrite?: Empty;
  fullscreen?: Empty;
}

export interface PageInfo {
  pageId: string;
  title: string;
  description?: string;
  version: number;
  access: "private" | "link-read" | "link-write";
  url: string;
  updatedAt: string;
}

/** The content `pages_publish` takes. Without a `typeVersion` it is of the newest version of its type. */
export type NewContent = Extract<PageContent, { kind: "html" }> | { kind: "type"; typeId: string; typeVersion?: number };

export type PageContent =
  | { kind: "html"; html: string; csp?: McpUiCsp; permissions?: McpUiPermissions }
  | { kind: "type"; typeId: string; typeVersion: number };
