import { createBoardDocument } from "@agentpages/board";
import { BOARD } from "@agentpages/protocol";
import { ADVERTISED, call, op, PAGE, type World, world } from "./store.ts";
import { pageOfType } from "./typed-page.ts";

const { model } = createBoardDocument({ maxElements: 40 });

/** A Store that has the model of boards. */
export const boardWorld = (): World =>
  world({ ports: { models: new Map([[BOARD, model]]) }, config: { capability: { ...ADVERTISED, state: { maxDocumentBytes: 1024, maxUpdateBytes: 1000, maxLiveBytes: 100_000, maxOpsPerCommit: 10, liveChanges: true, models: [BOARD] } } } });

/** What makes `PAGE` a board. */
export const BOARD_PAGE: [string, unknown][] = pageOfType({ [BOARD]: { live: BOARD } });

/** The same Store, with `PAGE` a board. */
export const newBoard = async (): Promise<World> => {
  const target = boardWorld();
  const [type, page] = BOARD_PAGE;
  if (type !== undefined) await call(target, type);
  if (page !== undefined) await call(target, page);
  return target;
};

export const drawing = (opNumber: number, ...ops: object[]): [string, unknown] => ["board_edit", { opId: op(opNumber), pageId: PAGE, ops }];

/** Notes that say these words, each under an id. */
export const noting = (opNumber: number, notes: Record<string, string>): [string, unknown] =>
  drawing(opNumber, { op: "insert", elements: Object.entries(notes).map(([id, text]) => ({ id, kind: "sticky", text })) });

export const looking = (view: object): [string, unknown] => ["board_read", { pageId: PAGE, view }];
