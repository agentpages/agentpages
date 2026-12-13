import * as v from "valibot";
import { Base64Schema, CountSchema, EmptySchema, IdSchema, type Raw } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { MAX_INSPECTED } from "../findings/constants.js";
import { PartReportSchema } from "../findings/schemas.js";
import type { ViewMethods } from "./methods.js";

const PartsSchema: Raw<string[]> = v.pipe(v.array(IdSchema), v.maxLength(MAX_INSPECTED));

export const VIEW_METHOD_SCHEMAS: ExchangeSchemas<ViewMethods> = {
  "agentpages/view/reveal": exchange(v.object({ collection: IdSchema, id: IdSchema }), EmptySchema),
  "agentpages/view/export": exchange(v.object({ format: IdSchema }), v.object({ blob: Base64Schema })),
  "agentpages/view/inspect": exchange(v.object({ parts: PartsSchema }), v.object({ seq: CountSchema, parts: PartsSchema, reports: v.pipe(v.array(PartReportSchema), v.maxLength(MAX_INSPECTED)) })),
};
