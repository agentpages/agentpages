import { proseModel } from "@agentpages/prose";
import { type Answer, PROSE, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Ports } from "@agentpages/server";
import { docTypeOf } from "./doc-type.ts";
import { ADVERTISED, ask, call, HTML, op, PAGE, publishing, resultOf, type World, world } from "./store.ts";

const { state } = ADVERTISED;

const ROOM = 262_144;

/** What a Store with the model of text advertises, with room for the schemas of a document and for files of Word. */
export const DOC_CAPABILITY = {
  ...ADVERTISED,
  limits: { ...ADVERTISED.limits, maxSchemaBytes: 4096 },
  files: { maxFileBytes: ROOM },
  ...(state && { state: { ...state, maxUpdateBytes: ROOM, maxLiveBytes: ROOM, models: [PROSE] } }),
};

/** What a server has that serves documents. */
export const DOCUMENTS = { types: [docTypeOf(HTML)], capability: DOC_CAPABILITY };

/** A Store with `PAGE`, a document of the type that agentpages brings, shared for writing. */
export interface DocWorld {
  target: World;
  url: string;
  /** A tool call of the owner: its result, or its failure. */
  agent: (tool: string, input: Record<string, unknown>) => Promise<unknown>;
  /** A method of a viewer's view of the page: its result, or its failure. */
  viewer: (subject: string, request: { method: string; params: unknown }) => Promise<unknown>;
}

export const outcomeOf = (answer: Answer): unknown => (answer.kind === "result" ? answer.result : answer.kind === "failure" ? answer.failure : answer);

export const docWorld = async (ports: Partial<Pick<Ports, "renderer" | "limiter">> = {}): Promise<DocWorld> => {
  const target = world({ ports: { ...ports, models: new Map([[PROSE, proseModel]]) }, config: { capability: DOC_CAPABILITY } });
  await call(target, ["types_publish", { ...docTypeOf(HTML), opId: op(90), baseVersion: 0 }]);
  const published = await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 91 }), content: { kind: "type", typeId: "doc" } }]);
  resultOf(TOOL_SCHEMAS.pages_publish.result, published);
  const url = resultOf(TOOL_SCHEMAS.pages_set_access.result, await call(target, ["pages_set_access", { opId: op(92), pageId: PAGE, access: "link-write" }])).url;
  return {
    target,
    url,
    agent: async (tool, input) => outcomeOf(await call(target, [tool, { pageId: PAGE, ...input }])),
    viewer: async (subject, request) => outcomeOf(await ask(target, { ...request, url, subject, name: subject })),
  };
};
