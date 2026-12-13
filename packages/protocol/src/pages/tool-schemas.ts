import * as v from "valibot";
import { CountSchema, EmptySchema, TimestampSchema } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { toolExchange } from "../input/exchange.js";
import { PageContentSchema, PageInfoSchema, PAGES_TOOL_PARAMS } from "./schemas.js";
import type { PagesTools } from "./tools.js";

const versions = v.object({
  versions: v.array(v.object({ version: CountSchema, createdAt: TimestampSchema })),
  nextCursor: v.exactOptional(v.string()),
});

export const PAGES_TOOL_SCHEMAS: ExchangeSchemas<PagesTools> = {
  pages_publish: toolExchange(PAGES_TOOL_PARAMS.pages_publish, sealed(PageInfoSchema)),
  pages_get: toolExchange(
    PAGES_TOOL_PARAMS.pages_get,
    sealed(v.intersect([PageInfoSchema, v.object({ content: PageContentSchema })])),
  ),
  pages_list: toolExchange(
    PAGES_TOOL_PARAMS.pages_list,
    sealed(v.object({ pages: v.array(PageInfoSchema), nextCursor: v.exactOptional(v.string()) })),
  ),
  pages_versions: toolExchange(PAGES_TOOL_PARAMS.pages_versions, sealed(versions)),
  pages_set_access: toolExchange(PAGES_TOOL_PARAMS.pages_set_access, sealed(PageInfoSchema)),
  pages_delete: toolExchange(PAGES_TOOL_PARAMS.pages_delete, sealed(EmptySchema)),
};
