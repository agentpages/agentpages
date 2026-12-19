import * as v from "valibot";
import { Base64Schema, CountSchema, EmptySchema, IdSchema, NoArraySchema, type Raw } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { MAX_INSPECTED } from "../findings/constants.js";
import { PartReportSchema } from "../findings/schemas.js";
import { MAX_LOSS_LENGTH, MAX_SHEET_SIDE, MAX_SHEETS } from "./constants.js";
import type { Printout, ViewMethods, ViewPrintParams } from "./methods.js";

const PartsSchema: Raw<string[]> = v.pipe(v.array(IdSchema), v.maxLength(MAX_INSPECTED));

const part = v.exactOptional(IdSchema);

const PrintSchema: Raw<ViewPrintParams> = v.pipe(NoArraySchema, v.variant("as", [
  v.object({ as: v.literal("pdf"), part, notes: v.exactOptional(v.literal(true)) }),
  v.object({ as: v.literal("png"), part }),
]));

const SideSchema = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_SHEET_SIDE));

const LossesSchema = v.pipe(v.array(v.pipe(v.string(), v.maxLength(MAX_LOSS_LENGTH))), v.maxLength(20));

const PrintoutSchema: Raw<Printout> = v.object({
  seq: CountSchema,
  parts: PartsSchema,
  sheets: v.pipe(v.array(IdSchema), v.maxLength(MAX_SHEETS)),
  sheet: v.object({ width: SideSchema, height: SideSchema }),
  losses: LossesSchema,
});

export const VIEW_METHOD_SCHEMAS: ExchangeSchemas<ViewMethods> = {
  "agentpages/view/reveal": exchange(v.object({ collection: IdSchema, id: IdSchema }), EmptySchema),
  "agentpages/view/inspect": exchange(v.object({ parts: PartsSchema }), v.object({ seq: CountSchema, parts: PartsSchema, reports: v.pipe(v.array(PartReportSchema), v.maxLength(MAX_INSPECTED)) })),
  "agentpages/view/print": exchange(PrintSchema, PrintoutSchema),
  "agentpages/view/export": exchange(v.object({ format: IdSchema, part }), v.object({ blob: Base64Schema, losses: LossesSchema })),
};
