import type { ToolName } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { boardWorld } from "./support/board-tools.ts";
import { documentWorld } from "./support/documents.ts";
import { faultsIn, mistakesOfTool, requiredOf } from "./support/mistakes.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { DECK_PORTS, WITH_DECKS } from "./support/stored-deck.ts";
import { TOOL_NAMES } from "./support/subjects.ts";
import { call, failureOf, type World, world } from "./support/store.ts";

const WORLDS = [documentWorld(), boardWorld(), world({ ports: DECK_PORTS, config: { capability: WITH_DECKS } }), world({ ports: { renderer: rendererOf(PICTURE).renderer } })];

const worldWith = (tool: ToolName): World => {
  const target = WORLDS.find(({ tools }) => tools.includes(tool));
  if (target === undefined) throw new Error(`No Store here has ${tool}.`);
  return target;
};

test.each(TOOL_NAMES)("[STORE-9] [STORE-10] [ERR-3] every mistake that the listing of %s tells one could make is refused, in words that put it right", async (tool) => {
  const target = worldWith(tool);
  const mistakes = mistakesOfTool(tool);
  const judged = await Promise.all(
    mistakes.map(async (mistake) => {
      const answer = await call(target, [tool, mistake.input]);
      return { what: mistake.what, message: failureOf(answer)?.message, faults: faultsIn(answer, mistake) };
    }),
  );

  expect(mistakes.length).toBeGreaterThan(2);
  expect(judged.filter(({ faults }) => faults.length > 0).slice(0, 5)).toStrictEqual([]);
});

test.each(TOOL_NAMES)("[ERR-3] the refusal of a call of %s that leaves everything out names all that is missing at once", async (tool) => {
  const answer = await call(worldWith(tool), [tool, { zzyzx: 1, wyvern: 2 }]);
  const named = String(failureOf(answer)?.message).split("\n- ").map((line) => line.split(":")[0]);

  expect(named).toStrictEqual(expect.arrayContaining(["zzyzx", "wyvern", ...requiredOf(tool)]));
});
