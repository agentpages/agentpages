import * as v from "valibot";
import { CountSchema, IdSchema, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { LayoutFindingSchema } from "../findings/schemas.js";
import { MAX_DIAGNOSTICS } from "./constants.js";
import type { RenderTools } from "./tools.js";
import type { Diagnostic } from "./types.js";

const SideSchema: Raw<number> = v.pipe(CountSchema, v.minValue(1));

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

export const RENDER_TOOL_PARAMS: { readonly [T in keyof RenderTools]: Raw<RenderTools[T]["params"]> } = {
  pages_render: v.object({
    pageId: UuidSchema,
    part: v.exactOptional(IdSchema),
    viewport: v.exactOptional(v.object({ width: SideSchema, height: SideSchema })),
    theme: v.exactOptional(v.picklist(["light", "dark"])),
    y: v.exactOptional(CountSchema),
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
