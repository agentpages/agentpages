import * as v from "valibot";
import { CountSchema, type Raw, UuidSchema } from "../common/schemas.js";
import { HereSchema } from "../presence/schemas.js";
import type { HereParams } from "./operations.js";
import type { Heads, HeadsResult } from "./types.js";

const HEADS = {
  version: CountSchema,
  seq: CountSchema,
  viewerSeq: v.exactOptional(CountSchema),
  comments: CountSchema,
};

export const HeadsSchema: Raw<Heads> = v.object(HEADS);

export const HeadsResultSchema: Raw<HeadsResult> = v.object({ ...HEADS, here: v.exactOptional(HereSchema) });

export const HereParamsSchema: Raw<HereParams> = v.object({ viewId: UuidSchema, mark: v.exactOptional(v.string()) });
