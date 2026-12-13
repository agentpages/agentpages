import { BOARD_GUIDES } from "@agentpages/board";
import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { newBoard } from "./support/board-tools.ts";
import { call, op, PAGE, resultOf } from "./support/store.ts";

const examplesIn = (guide: string): string[] => [...guide.matchAll(/```json\n(?<json>.+?)```/gsu)].map(({ groups }) => String(groups?.json));

const EXAMPLES = Object.entries(BOARD_GUIDES).flatMap(([topic, guide]) => examplesIn(guide).map((json, index): [string, string] => [`${String(index + 1)} of ${topic}`, json]));

test("[BOARD-27] the guide of boards has examples", () => {
  expect(EXAMPLES.map(([name]) => name)).toStrictEqual(["1 of drawing", "2 of drawing"]);
});

test.each(EXAMPLES)("[BOARD-27] a Store takes example %s, and finds nothing to mend", async (_name, json) => {
  const ops: unknown = JSON.parse(json);
  const answer = await call(await newBoard(), ["board_edit", { opId: op(2), pageId: PAGE, ops }]);

  expect(resultOf(TOOL_SCHEMAS.board_edit.result, answer).findings).toStrictEqual({ shown: [], more: 0 });
});
