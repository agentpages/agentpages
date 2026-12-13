import { type PagesVersionsParams, type PagesVersionsResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import { type Handler, list, ok, parsed, query } from "../pipeline/index.js";
import type { Principal } from "../access/principal.js";
import { versionsPrefix } from "./keys.js";
import { readablePage } from "./target.js";

export const pagesVersions: Handler<PagesVersionsParams, PagesVersionsResult, Principal> = query(
  TOOL_SCHEMAS.pages_versions,
  {
    target: readablePage(),
    run: async ({ params }, tx) => {
      const listed = await list({ tx, prefix: versionsPrefix(params.pageId), paging: params });
      if (!listed.ok) return listed;
      const { rows, next } = listed.value;
      const versions = rows.map(([, stored]) => stored);
      return ok(parsed(TOOL_SCHEMAS.pages_versions.result, { versions, ...next }));
    },
  },
);
