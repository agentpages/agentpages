import * as v from "valibot";
import { FRAME_URL_PATTERN } from "../common/patterns.js";
import { IdSchema, NameSchema } from "../common/schemas.js";
import { exchange, sealed } from "../common/seal.js";
import type { ExchangeSchemas, Schema } from "../common/validate.js";
import type { FrameMessage, FramesMethods } from "./methods.js";

export const FrameMessageSchema: Schema<FrameMessage> = sealed(v.object({ frame: IdSchema, message: v.unknown() }));

export const FRAMES_METHOD_SCHEMAS: ExchangeSchemas<FramesMethods> = {
  "agentpages/frames/open": exchange(
    v.object({ url: v.pipe(v.string(), v.regex(FRAME_URL_PATTERN)) }),
    v.object({ frame: IdSchema, src: v.string(), title: NameSchema, access: v.picklist(["private", "link-read", "link-write"]) }),
  ),
};
