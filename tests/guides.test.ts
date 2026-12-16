import { expect, test } from "vitest";
import { agentOf, called, type Server, started } from "./support/app.ts";
import { docTypeOf } from "./support/doc-type.ts";
import { type Call, docEdit, docRead, documentWorld, NEW_DOCUMENT, textIn, writing } from "./support/documents.ts";
import { isObject } from "./support/json.ts";
import { spec } from "./support/spec.ts";
import { call, HTML, inTurn, op, PAGE } from "./support/store.ts";

const DOC = docTypeOf(HTML);

const instructionsIn = async (server: Server): Promise<string> => String((await agentOf(server)).getInstructions());

/** The topics that a text offers: `topic` before something. */
const offered = (text: string): string[] => [...text.matchAll(/`(\w+)` before/gu)].map(([, topic = ""]) => topic);

/** A server with a document of the type these guides are of. */
const withDocument = async (guides: Record<string, string>, markdown: string): Promise<Server> => {
  const server = await started({ types: [{ ...DOC, guides }] });
  await inTurn([NEW_DOCUMENT, writing(2, markdown)], (request) => called(server, request));
  return server;
};

test("[STORE-8] the instructions say how to choose ids, repeat a call and read on, of every Store", async () => {
  const instructions = await instructionsIn(await started());

  expect(instructions).toContain("UUIDs that you choose, written in lowercase");
  expect(instructions).toContain("repeat it with the same `opId` and the same input");
  expect(instructions).toContain("A refused call did nothing");
  expect(instructions).toContain("send it back unchanged as `cursor`");
});

test("[TYPES-16] the instructions offer the topics of documents, each with what it is for, and no other", async () => {
  expect(offered(await instructionsIn(await started())).toSorted()).toStrictEqual(Object.keys(DOC.guides).toSorted());
});

/** Section 5.7 of the spec: the codes of its table. */
const docSection = spec.split("### 5.7 Documents")[1]?.split("### 5.8 Boards")[0] ?? "";
const codes = [...docSection.matchAll(/^\| `(\w+)` \| `(?:Conflict|InvalidParams|NotFound)` \|/gmu)].map(([, code = ""]) => code);

test.each(codes)("[TYPES-19] one guide teaches what to do about %s", (code) => {
  expect(Object.values(DOC.guides).filter((text) => text.includes(`\`${code}\``))).toHaveLength(1);
});

const START = "We ship on Friday if the checks pass.\n\nThe old one\n\n# Risks\n\nNone yet.\n\n| Item | Due |\n|---|---|\n| Tests | Mon |";

/** The calls that the examples of a guide are: a list is the ops of an edit, and an object a commit. They are of a document whose outline this is: the blocks they name are its heading and its table. */
const examplesIn = (guide: string, outline: string): Call[] => {
  const [heading, table] = ["# Risks", "| Item"].map((start) => outline.split("\n").find((line) => line.includes(start))?.slice(1).split(" ") ?? []);
  const there = [["k3f9a", heading?.[0]], ["1a2b3c4d", heading?.[1]], ["t7m2q", table?.[0]], ["5e6f7a8b", table?.[1]]] as const;
  const named = (json: string): string => there.reduce((text, [example, real]) => text.replaceAll(example, String(real)), json);
  const examples = [...guide.matchAll(/```json\n(?<json>.+?)\n```/gsu)].map(({ groups }): unknown => JSON.parse(named(String(groups?.json))));
  return examples.map((example, at) => (isObject(example) ? ["state_commit", { pageId: PAGE, opId: op(3 + at), ...example }] : docEdit(3 + at, ...[example].flat())));
};

const isRefusal = (answer: unknown): boolean => isObject(answer) && "error" in answer;

test.each(Object.entries(DOC.guides))("[TYPES-16] a Store takes every example of the guide of %s", async (_, guide) => {
  const server = await withDocument(DOC.guides, START);
  const outline = textIn(await called(server, docRead({ kind: "outline" })));
  const answers = await inTurn(examplesIn(guide, outline), (request) => called(server, request));

  expect(answers.filter(isRefusal)).toStrictEqual([]);
});

const MISSING: Call = docEdit(3, { op: "delete", target: { find: "Sunday" } });

test("[ERR-5] [TYPES-19] a refusal names the first topic that has its code in backquotes", async () => {
  const guides = { a: "Not find_none, nor ```find_none```.", b: "On `find_none`, quote again.", c: "`find_none` `block_gone`" };
  const server = await withDocument(guides, START);

  await expect(called(server, MISSING)).resolves.toMatchObject({
    code: "find_none",
    topic: "b",
    message: expect.stringMatching(/ is not there\. [^]*\ntypes_guide \{ "typeId": "doc", "topics": \["b"\] \} teaches this\.$/u) as unknown,
  });
  await expect(called(server, docRead({ kind: "block", id: "none" }))).resolves.toMatchObject({ code: "block_gone", topic: "c" });
});

/** Publishes a version of a type of the agent's own, with one topic. */
const publishing = (baseVersion: number, topic: string): Call => [
  "types_publish",
  { ...DOC, typeId: "memo", guides: { [topic]: "`find_none`" }, opId: op(7 + baseVersion), baseVersion },
];

test("[TYPES-19] the topic is of the newest version of the type, also on a page of an older one", async () => {
  const server = await started();
  const page: Call = ["pages_publish", { ...NEW_DOCUMENT[1], content: { kind: "type", typeId: "memo" } }];
  await inTurn([publishing(0, "old"), page, publishing(1, "new")], (request) => called(server, request));

  await expect(called(server, MISSING)).resolves.toMatchObject({ topic: "new" });
});

test("[TYPES-19] a refusal that no topic is about has none", async () => {
  const target = documentWorld();
  const type: Call = ["types_publish", { ...DOC, guides: { other: "`find_repeats`" }, opId: op(8), baseVersion: 0 }];
  await inTurn([type, NEW_DOCUMENT], (request) => call(target, request));
  const answer = await call(target, MISSING);

  expect(answer).toMatchObject({ failure: { code: "find_none" } });
  expect(answer).not.toHaveProperty("failure.topic");
});

test("[TYPES-18] the refusal of a topic names those there are", async () => {
  const server = await started({ types: [DOC, { ...DOC, typeId: "bare", guides: {} }] });

  await expect(called(server, ["types_guide", { typeId: "doc", topics: ["edits"] }])).resolves.toMatchObject({
    error: "NotFound",
    message: "The type doc has no topic edits. There are: chips, comments, editing, styling, tables, tabs, visuals.",
  });
  await expect(called(server, ["types_guide", { typeId: "bare", topics: ["edits", "more"] }])).resolves.toMatchObject({
    message: "The type bare has no topic edits. There are none.\nThe type bare has no topic more. There are none.",
  });
});
