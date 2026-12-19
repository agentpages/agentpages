import { BOARD_COLORS } from "@agentpages/protocol";
import { whiteboardType } from "@agentpages/whiteboard";
import { expect, test } from "vitest";
import { called, type Server, started } from "./support/app.ts";
import { instructionsIn, offered } from "./support/guides.ts";
import { isObject } from "./support/json.ts";
import { spec } from "./support/spec.ts";
import { HTML, inTurn, op, PAGE } from "./support/store.ts";

type Call = [string, Record<string, unknown>];

const { guides } = whiteboardType(HTML);

const NEW_BOARD: Call = ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Board", content: { kind: "type", typeId: "whiteboard" } }];

const examplesIn = (guide: string): unknown[] => [...guide.matchAll(/```json\n(?<json>.+?)\n```/gsu)].map(({ groups }): unknown => JSON.parse(String(groups?.json)));

/** A list is the ops of an edit, and an object the view of a read. */
const callOf = (example: unknown, at: number): Call =>
  Array.isArray(example) ? ["board_edit", { opId: op(10 + at), pageId: PAGE, ops: example }] : ["board_read", { pageId: PAGE, view: example }];

/** A server with an empty board, at which these calls were made. */
const boardAfter = async (...calls: Call[]): Promise<Server> => {
  const server = await started({ types: [whiteboardType(HTML)] });
  await inTurn([NEW_BOARD, ...calls], (request) => called(server, request));
  return server;
};

const [FLOW_CHART = []] = examplesIn(String(guides.drawing));

const isRefusal = (answer: unknown): boolean => isObject(answer) && "error" in answer;

test("[TYPES-16] the instructions offer the topics of whiteboards, each with what it is for, and no other", async () => {
  expect(offered(await instructionsIn(await started()), "whiteboard").toSorted()).toStrictEqual(Object.keys(guides).toSorted());
});

test.each(BOARD_COLORS)("[BOARD-16] the guide of drawing names the colour %s", (color) => {
  expect(String(guides.drawing)).toMatch(new RegExp(`\\b${color}\\b`, "u"));
});

/** Section 5.8 of the spec: the codes of its table. */
const boardSection = spec.split("### 5.8 Boards")[1]?.split("## 6. Types")[0] ?? "";
const codes = [...boardSection.matchAll(/^\| `(\w+)` \| `\w+` \|/gmu)].map(([, code = ""]) => code);

test.each(codes)("[TYPES-19] one guide of whiteboards teaches what to do about %s", (code) => {
  expect(Object.values(guides).filter((text) => text.includes(`\`${code}\``))).toHaveLength(1);
});

test.each(examplesIn(String(guides.drawing)).map((example, at) => [at + 1, example]))("[BOARD-7] example %s of drawing is taken on an empty board, with nothing to mend", async (_, example) => {
  const server = await boardAfter();

  await expect(called(server, callOf(example, 0))).resolves.toMatchObject({ findings: { shown: [], more: 0 } });
});

/** An example with the hash that `@id` has on the board in place of its own. */
const withHashes = async (server: Server, example: unknown): Promise<unknown> => {
  const json = JSON.stringify(example);
  const [, id = ""] = /"element":"(\w+)"\},"ifHash":"1a2b3c4d"/u.exec(json) ?? [];
  if (id === "") return example;
  const read = await called(server, ["board_read", { pageId: PAGE, view: { kind: "element", id } }]);
  const [, hash = ""] = new RegExp(`@${id} (\\w{8})`, "u").exec(String(isObject(read) ? read.text : "")) ?? [];
  return JSON.parse(json.replace("1a2b3c4d", hash));
};

test("[TYPES-16] a Store takes every example of editing, on the board of the flow chart", async () => {
  const server = await boardAfter(callOf(FLOW_CHART, 0));
  const examples = examplesIn(String(guides.editing)).map((example, at) => ({ example, at: at + 1 }));
  const answers = await inTurn(examples, async ({ example, at }) => called(server, callOf(await withHashes(server, example), at)));

  expect(answers.filter(isRefusal)).toStrictEqual([]);
});

test("[ERR-5] [TYPES-19] a refusal of the board tools names the topic that teaches it", async () => {
  const server = await boardAfter(callOf(FLOW_CHART, 0));

  await expect(called(server, callOf([{ op: "delete", target: { element: "talk" } }], 1))).resolves.toMatchObject({
    code: "guard_missing",
    topic: "editing",
    message: expect.stringMatching(/\ntypes_guide \{ "typeId": "whiteboard", "topics": \["editing"\] \} teaches this\.$/u) as unknown,
  });
  await expect(called(server, callOf({ kind: "element", id: "none" }, 2))).resolves.toMatchObject({ code: "target_none", topic: "editing" });
});
