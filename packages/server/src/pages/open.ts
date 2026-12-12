import { HOST_OPERATION_SCHEMAS, type Opened, type Presented, TOOL_SCHEMAS } from "@agentpages/protocol";
import { type Handler, ok, parsed, query } from "../pipeline/index.js";
import { NEED } from "../access/permits.js";
import type { Principal } from "../access/principal.js";
import { typeVersionKey } from "../types/keys.js";
import { currentContent } from "./records.js";
import { accessTo, linkedPage } from "./target.js";

export const pagesOpen: Handler<Presented, Opened, Principal> = query(HOST_OPERATION_SCHEMAS.pages_open, {
  target: linkedPage<Presented>(NEED.read),
  run: async ({ target: page, principal, params: { url } }, tx) => {
    const opened = { page: page.info, viewerAccess: accessTo(page, { principal, link: url }) };
    const content = await currentContent(tx, page);
    if (content.kind === "html") return ok(parsed(HOST_OPERATION_SCHEMAS.pages_open.result, { ...opened, view: content }));
    const type = parsed(TOOL_SCHEMAS.types_get.result, await tx.get(typeVersionKey(content)));
    return ok(parsed(HOST_OPERATION_SCHEMAS.pages_open.result, { ...opened, view: type.content, type }));
  },
});
