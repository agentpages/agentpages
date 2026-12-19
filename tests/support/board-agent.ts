import { createBoardDocument, readBoard, type Board } from "@agentpages/board";
import { TOOL_SCHEMAS, type BoardEdited, type BoardLook, type BoardOp, type LiveAsked, type NewBoardElement, type Schema, validate } from "@agentpages/protocol";
import { type Open, readingOf } from "./things-live.ts";
import { kept, MAX_UPDATE_BYTES, save, worked } from "./prose-live.ts";

const answer = <T>(schema: Schema<T>, result: unknown): T => {
  if (typeof result !== "object" || result === null) throw new Error("Expected a board answer.");
  const check = validate(schema, { ...result, seq: 1 });
  if (!check.ok) throw new Error(JSON.stringify(check.issues));
  return check.value;
};

export const withOps = (ops: unknown[], files: string[] = []): LiveAsked => ({
  edit: { ops, files },
  by: { id: "agent" },
  maxUpdateBytes: MAX_UPDATE_BYTES,
});

export const editBoard = (board: Open<Board>, ...ops: BoardOp[]): BoardEdited => {
  const made = worked(board.of.model.edit(board, withOps(ops, ["photo"])));
  save(board, made.change);
  const { text, notices, findings } = answer(TOOL_SCHEMAS.board_edit.result, made.answer);
  return { text, notices, findings };
};

const whole: BoardLook = { kind: "board" };

export const look = (board: Open<Board>, view: BoardLook = whole): string =>
  answer(TOOL_SCHEMAS.board_read.result, worked(board.of.model.read(board, view))).text;

export const startBoard = (...elements: NewBoardElement[]): Open<Board> => {
  const board = { ...kept(), of: { ...createBoardDocument({ maxElements: 5000 }), read: readBoard } };
  if (elements.length > 0) editBoard(board, { op: "insert", elements });
  return board;
};

export const sticky = (id: string, at?: [number, number]): NewBoardElement => ({ id, kind: "sticky", ...(at && { at }) });

export const arrow = (from: string, to: string): NewBoardElement => ({ kind: "line", from, to, head: "end" });

/** Where each element with a place of its own is, in the order they are painted. */
export const positions = (board: Open<Board>): number[][] => {
  const current = readingOf(board);
  return [...current.elements.values()].flatMap((element) => "at" in element ? [element.at] : []);
};
