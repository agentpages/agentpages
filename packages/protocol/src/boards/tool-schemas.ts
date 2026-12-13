import * as v from "valibot";
import { closed, CountSchema, UuidSchema } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { toolExchange } from "../input/exchange.js";
import { FindingsSchema, guardedOps, OpsSchema, ViewSchema } from "./schemas.js";
import type { BoardTools } from "./tools.js";

const editExchange = toolExchange(
  closed({ opId: UuidSchema, pageId: UuidSchema, ops: OpsSchema }),
  sealed(v.object({ seq: CountSchema, text: v.string(), notices: v.array(v.string()), findings: FindingsSchema })),
);

export const BOARD_TOOL_SCHEMAS: ExchangeSchemas<BoardTools> = {
  board_edit: { params: guardedOps(editExchange.params), result: editExchange.result },
  board_read: toolExchange(
    closed({ pageId: UuidSchema, view: ViewSchema }),
    sealed(v.object({ seq: CountSchema, text: v.string() })),
  ),
};
