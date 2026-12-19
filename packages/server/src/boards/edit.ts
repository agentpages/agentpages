import { type BoardAsk, type BoardEditParams, type BoardEditResult, type StateLimits, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { fileIdsOf } from "../files/ids.js";
import { edited } from "../live/edit.js";
import { mainOf } from "../live/main.js";
import { pageEdit } from "../live/tools.js";
import { type Handler, ok, parsed } from "../pipeline/index.js";
import { taught } from "../types/guides.js";

const { board_edit: SCHEMAS } = TOOL_SCHEMAS;

/** `board_edit` of a Store with these limits: one commit of every op, or none. */
export const boardEdit = (limits: StateLimits): Handler<BoardEditParams, BoardEditResult, Agent> =>
  pageEdit<BoardEditParams, BoardEditResult>(
    SCHEMAS,
    taught(async (context, tx) => {
      const { params: { ops, pageId }, target: page } = context;
      const board = await mainOf(tx, { page, sought: "board" });
      if (!board.ok) return board;
      const edit: BoardAsk = { ops, files: await fileIdsOf(tx, pageId) };
      const made = await edited(tx, { context, limits, named: board.value, edit, isQuiet: true });
      return made.ok ? ok({ result: parsed(SCHEMAS.result, Object.assign({}, made.value.answer, { seq: made.value.seq })), committed: made.value.committed }) : made;
    }),
  );
