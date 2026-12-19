import { type BoardReadParams, type BoardReadResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { mainOf } from "../live/main.js";
import { pageRead } from "../live/tools.js";
import { type Handler, ok, parsed } from "../pipeline/index.js";
import { taught } from "../types/guides.js";
import { seen } from "./look.js";

const { board_read: SCHEMAS } = TOOL_SCHEMAS;

/** `board_read`: what is on a board now, or what changed on it. */
export const boardRead: Handler<BoardReadParams, BoardReadResult, Agent> = pageRead<BoardReadParams, BoardReadResult>(
  SCHEMAS,
  taught(async (context, tx) => {
    const board = await mainOf(tx, { page: context.target, sought: "board" });
    if (!board.ok) return board;
    const read = await seen(tx, { context, named: board.value, view: context.params.view });
    return read.ok ? ok(parsed(SCHEMAS.result, read.value)) : read;
  }),
);
