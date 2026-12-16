import * as v from "valibot";
import { EmptySchema, IdSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import type { ViewMethods } from "./methods.js";

export const VIEW_METHOD_SCHEMAS: ExchangeSchemas<ViewMethods> = {
  "agentpages/view/reveal": exchange(v.object({ collection: IdSchema, id: IdSchema }), EmptySchema),
};
