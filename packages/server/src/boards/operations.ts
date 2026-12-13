import { BOARD, type BoardTools, type Capability } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Handler } from "../pipeline/index.js";
import { boardEdit } from "./edit.js";
import { boardRead } from "./read.js";

export type BoardToolHandlers = { readonly [T in keyof BoardTools]: Handler<BoardTools[T]["params"], BoardTools[T]["result"], Agent> };

/** The tools of boards, of a Store that advertises their model. */
export const boardToolsOf = ({ state }: Capability): Partial<BoardToolHandlers> =>
  state?.models.includes(BOARD) === true ? { board_edit: boardEdit(state), board_read: boardRead } : {};
