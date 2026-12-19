import { DeckEditSchema, DeckReadSchema } from "./schemas.js";
import { toolExchange } from "../input/exchange.js";
import { sealed } from "../common/seal.js";
import { CountSchema } from "../common/schemas.js";
import type { DeckTools } from "./tools.js";
import * as v from "valibot";
import type { ExchangeSchemas } from "../common/validate.js";

export const DECK_TOOL_SCHEMAS: ExchangeSchemas<DeckTools> = {
  deck_edit: toolExchange(DeckEditSchema, sealed(v.object({ seq: CountSchema, text: v.string(), notices: v.array(v.string()), layout: v.exactOptional(v.string()) }))),
  deck_read: toolExchange(DeckReadSchema, sealed(v.object({ seq: CountSchema, text: v.string() }))),
};
