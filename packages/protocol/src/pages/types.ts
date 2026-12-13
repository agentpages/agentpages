import type { JsonObject } from "../common/types.js";

/** The MCP Apps `_meta.ui.csp` object. */
export type McpUiCsp = JsonObject;

/** The MCP Apps `_meta.ui.permissions` object. */
export type McpUiPermissions = JsonObject;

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
