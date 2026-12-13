import { BoardEditSchema, BoardReadSchema, SizeSchema } from "./schemas.js";
import { toolExchange } from "../input/exchange.js";
import { sealed } from "../common/seal.js";
import { CountSchema, IdSchema, type Raw } from "../common/schemas.js";
import type { BoardTools } from "./tools.js";
import type { BoardBox, BoardFinding, BoardFindings } from "./types.js";
import * as v from "valibot";
import type { ExchangeSchemas } from "../common/validate.js";

const WholeSchema = v.pipe(v.number(), v.integer());

const BoxSchema: Raw<BoardBox> = v.object({ x: WholeSchema, y: WholeSchema, w: WholeSchema, h: WholeSchema });

const FindingSchema: Raw<BoardFinding> = v.variant("finding", [
  v.object({ finding: v.literal("overlap"), elements: v.strictTuple([IdSchema, IdSchema]), boxes: v.strictTuple([BoxSchema, BoxSchema]) }),
  v.object({ finding: v.literal("text_overflow"), element: IdSchema, size: SizeSchema }),
  v.object({ finding: v.literal("line_crosses"), line: IdSchema, element: IdSchema }),
  v.object({ finding: v.literal("far"), element: IdSchema }),
]);

const FindingsSchema: Raw<BoardFindings> = v.object({ shown: v.array(FindingSchema), more: CountSchema });

export const BOARD_TOOL_SCHEMAS: ExchangeSchemas<BoardTools> = {
  board_edit: toolExchange(BoardEditSchema, sealed(v.object({ seq: CountSchema, text: v.string(), notices: v.array(v.string()), findings: FindingsSchema }))),
  board_read: toolExchange(BoardReadSchema, sealed(v.object({ seq: CountSchema, text: v.string() }))),
};
