import * as v from "valibot";
import { sealed } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { toolExchange } from "../input/exchange.js";
import { GuidesSchema, TypeContentSchema, TypeInfoRaw, TYPES_TOOL_PARAMS } from "./schemas.js";
import type { TypesTools } from "./tools.js";

export const TYPES_TOOL_SCHEMAS: ExchangeSchemas<TypesTools> = {
  types_publish: toolExchange(TYPES_TOOL_PARAMS.types_publish, sealed(TypeInfoRaw)),
  types_get: toolExchange(
    TYPES_TOOL_PARAMS.types_get,
    sealed(v.intersect([TypeInfoRaw, v.object({ guides: GuidesSchema, content: TypeContentSchema })])),
  ),
  types_list: toolExchange(
    TYPES_TOOL_PARAMS.types_list,
    sealed(v.object({ types: v.array(TypeInfoRaw), nextCursor: v.exactOptional(v.string()) })),
  ),
  types_guide: toolExchange(TYPES_TOOL_PARAMS.types_guide, sealed(v.object({ guides: GuidesSchema }))),
};
