import * as v from "valibot";
import { CountSchema, IdSchema, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { MAX_DIAGNOSTICS } from "./constants.js";
import type { RenderTools } from "./tools.js";
import type { Crop, Diagnostic } from "./types.js";

const SideSchema: Raw<number> = v.pipe(CountSchema, v.minValue(1));

const ShareSchema: Raw<number> = v.pipe(v.number(), v.minValue(0), v.maxValue(1));

const CropSchema: Raw<Crop> = v.object({ x: ShareSchema, y: ShareSchema, width: ShareSchema, height: ShareSchema });

const DiagnosticSchema: Raw<Diagnostic> = v.variant("kind", [
  v.object({ kind: v.literal("script-error"), message: v.string() }),
  v.object({
    kind: v.literal("request-failed"),
    url: v.string(),
    reason: v.picklist(["csp", "network", "http"]),
    status: v.exactOptional(CountSchema),
  }),
]);

export const RENDER_TOOL_PARAMS: { readonly [T in keyof RenderTools]: Raw<RenderTools[T]["params"]> } = {
  pages_render: v.object({
    pageId: UuidSchema,
    viewport: v.exactOptional(v.object({ width: SideSchema, height: SideSchema })),
    theme: v.exactOptional(v.picklist(["light", "dark"])),
    y: v.exactOptional(CountSchema),
    part: v.exactOptional(v.object({ block: IdSchema, crop: v.exactOptional(CropSchema) })),
  }),
};

export const RENDER_TOOL_SCHEMAS: ExchangeSchemas<RenderTools> = {
  pages_render: exchange(
    RENDER_TOOL_PARAMS.pages_render,
    v.object({
      version: CountSchema,
      seq: CountSchema,
      settled: v.boolean(),
      image: v.object({ mimeType: v.literal("image/png"), width: CountSchema, height: CountSchema }),
      page: v.object({ width: CountSchema, height: CountSchema }),
      diagnostics: v.pipe(v.array(DiagnosticSchema), v.maxLength(MAX_DIAGNOSTICS)),
      diagnosticsTruncated: v.boolean(),
    }),
  ),
};
