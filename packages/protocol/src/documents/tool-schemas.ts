import * as v from "valibot";
import { CountSchema } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { toolExchange } from "../input/exchange.js";
import { DocEditSchema, DocReadSchema } from "./schemas.js";
import type { DocTools } from "./tools.js";

export const DOC_TOOL_SCHEMAS: ExchangeSchemas<DocTools> = {
  doc_edit: toolExchange(
    DocEditSchema,
    sealed(v.object({ seq: CountSchema, revision: CountSchema, text: v.string(), notices: v.array(v.string()) })),
  ),
  doc_read: toolExchange(DocReadSchema, sealed(v.object({ revision: CountSchema, text: v.string() }))),
};
