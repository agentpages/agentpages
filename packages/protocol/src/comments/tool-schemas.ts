import { sealed } from "../common/seal.js";
import type { ExchangeSchemas } from "../common/validate.js";
import { toolExchange } from "../input/exchange.js";
import { COMMENTS_TOOL_PARAMS, ThreadSchema, ThreadsSchema } from "./schemas.js";
import type { CommentsTools } from "./tools.js";

export const COMMENTS_TOOL_SCHEMAS: ExchangeSchemas<CommentsTools> = {
  comments_start: toolExchange(COMMENTS_TOOL_PARAMS.comments_start, sealed(ThreadSchema)),
  comments_list: toolExchange(COMMENTS_TOOL_PARAMS.comments_list, sealed(ThreadsSchema)),
  comments_reply: toolExchange(COMMENTS_TOOL_PARAMS.comments_reply, sealed(ThreadSchema)),
  comments_resolve: toolExchange(COMMENTS_TOOL_PARAMS.comments_resolve, sealed(ThreadSchema)),
  comments_reopen: toolExchange(COMMENTS_TOOL_PARAMS.comments_reopen, sealed(ThreadSchema)),
  comments_react: toolExchange(COMMENTS_TOOL_PARAMS.comments_react, sealed(ThreadSchema)),
};
