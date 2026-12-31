import * as v from "valibot";
import { MAX_COUNT } from "../common/constants.js";
import { CountSchema, IdSchema, NoArraySchema, type Raw } from "../common/schemas.js";
import { MAX_FINDINGS } from "./constants.js";
import type { AtEdges, LayoutFinding, LaidOut, PartReport } from "./types.js";

const PlaceSchema: Raw<number> = v.pipe(v.number(), v.safeInteger());

const MeasureSchema: Raw<number> = v.pipe(v.number(), v.minValue(0), v.maxValue(MAX_COUNT));

const ColorSchema: Raw<string> = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/u));

const LaidOutSchema: Raw<LaidOut> = v.object({
  id: IdSchema,
  box: v.object({ x: PlaceSchema, y: PlaceSchema, width: CountSchema, height: CountSchema }),
});

const elements: Raw<LaidOut[]> = v.pipe(v.array(LaidOutSchema), v.minLength(1), v.maxLength(2));

const AtEdgesSchema: Raw<AtEdges> = v.pipe(
  NoArraySchema,
  v.object({ left: v.exactOptional(CountSchema), top: v.exactOptional(CountSchema), right: v.exactOptional(CountSchema), bottom: v.exactOptional(CountSchema) }),
);

export const LayoutFindingSchema: Raw<LayoutFinding> = v.variant("kind", [
  v.object({ kind: v.literal("overflow"), elements, content: v.object({ width: CountSchema, height: CountSchema }) }),
  v.object({ kind: v.literal("off_canvas"), elements, past: AtEdgesSchema }),
  v.object({ kind: v.literal("near_edge"), elements, gap: AtEdgesSchema }),
  v.object({ kind: v.literal("overlap"), elements, area: CountSchema }),
  v.object({ kind: v.literal("touching"), elements, gap: CountSchema }),
  v.object({ kind: v.literal("small_text"), elements, size: CountSchema, least: MeasureSchema }),
  v.object({ kind: v.literal("contrast"), elements, ratio: MeasureSchema, least: MeasureSchema, color: ColorSchema, behind: ColorSchema }),
  v.object({ kind: v.literal("empty"), elements }),
]);

export const PartReportSchema: Raw<PartReport> = v.object({
  part: IdSchema,
  findings: v.pipe(v.array(LayoutFindingSchema), v.maxLength(MAX_FINDINGS)),
  truncated: v.boolean(),
});
