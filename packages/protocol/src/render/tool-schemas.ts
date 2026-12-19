import * as v from "valibot";
import { CountSchema, type Raw } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { LayoutFindingSchema } from "../findings/schemas.js";
import { toolExchange } from "../input/exchange.js";
import { MAX_DIAGNOSTICS } from "./constants.js";
import { RENDER_TOOL_PARAMS } from "./schemas.js";
import type { RenderTools } from "./tools.js";
import type { Diagnostic } from "./types.js";

const DiagnosticSchema: Raw<Diagnostic> = v.union([
  v.object({ kind: v.literal("script-error"), message: v.string() }),
  v.object({
    kind: v.literal("request-failed"),
    url: v.string(),
    reason: v.picklist(["csp", "network", "http"]),
    status: v.exactOptional(CountSchema),
  }),
  LayoutFindingSchema,
]);

export const RENDER_TOOL_SCHEMAS: ExchangeSchemas<RenderTools> = {
  pages_render: toolExchange(
    RENDER_TOOL_PARAMS.pages_render,
    sealed(v.object({
      version: CountSchema,
      seq: CountSchema,
      settled: v.boolean(),
      image: v.object({ mimeType: v.literal("image/png"), width: CountSchema, height: CountSchema }),
      page: v.object({ width: CountSchema, height: CountSchema }),
      diagnostics: v.pipe(v.array(DiagnosticSchema), v.maxLength(MAX_DIAGNOSTICS)),
      diagnosticsTruncated: v.boolean(),
    })),
  ),
};
