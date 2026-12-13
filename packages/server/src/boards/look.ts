import type { BoardLook, BoardView } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { shown } from "../live/read.js";
import { ok, type Outcome } from "../pipeline/index.js";
import { pageScope } from "../state/keys.js";
import { seqOf } from "../state/records.js";
import { partsAt, type BoardReading } from "./board.js";

interface Looking extends BoardReading {
  view: BoardView;
}

/** A view as the model of boards takes it: what the board was, in place of the commit that left it so. */
const lookOf = async (tx: Reader, { view, ...reading }: Looking): Promise<Outcome<BoardLook>> => {
  if (view.kind !== "since") return ok(view);
  const was = await partsAt(tx, { ...reading, since: view.seq });
  return was.ok ? ok({ kind: "since", was: was.value }) : was;
};

/** What an agent is shown of a board, with the last commit that was read. */
export const seen = async (tx: Reader, looking: Looking): Promise<Outcome<unknown>> => {
  const { context: { deps, target: page }, named } = looking;
  const look = await lookOf(tx, looking);
  if (!look.ok) return look;
  const read = await shown(tx, { deps, page, named, view: look.value });
  return read.ok ? ok(Object.assign({}, read.value.answer, { seq: await seqOf(tx, pageScope(page.info.pageId)) })) : read;
};
