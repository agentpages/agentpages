import { connect } from "@agentpages/client";
import { blocksOf, createDocSession, docOf, docType, type DocSession, type Stored } from "@agentpages/doc";
import { type Link, serve } from "@agentpages/host";
import { type Answer, type Document, PROTOCOL_VERSION, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { counter, manualTimers, portPair } from "./bridge.ts";
import { failed, settle } from "./host.ts";
import { ADVERTISED, call, declaring, inTurn, op, PAGE, publishing, resultOf, uuid, type World, world } from "./store.ts";

/** Limits that edits of a small document reach. */
export const LIMITS = { ...ADVERTISED.state, maxDocumentBytes: 4096, maxOpsPerCommit: 3, maxTreeDepth: 3, liveChanges: true };

const CAPABILITY = { ...ADVERTISED, limits: { ...ADVERTISED.limits, maxSchemaBytes: 100_000 }, state: LIMITS };

/** What the way from the host to the Store does: nothing arrives while it is `down`, and no answer to a commit comes back while it is `deaf`. */
export type Way = "up" | "down" | "deaf";

export interface LiveDoc {
  session: DocSession;
  way: { now: Way };
  /** The blocks of the page, as an agent reads them. */
  read: () => Promise<Document[]>;
  /** A commit of the agent's. Resolves with whether the Store took it. */
  write: (ops: object[]) => Promise<boolean>;
  /** Moves the time on. */
  advance: (ms: number) => void;
  /** What callbacks of the page threw. */
  reported: unknown[];
}

const docPage = async (): Promise<{ target: World; url: string }> => {
  const target = world({ config: { capability: CAPABILITY } });
  const { typeId, ...type } = docType("<p></p>");
  await call(target, ["types_publish", { ...declaring(typeId, 8), ...type }]);
  const content = { kind: "type", typeId, typeVersion: 1 };
  await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content }]);
  const shared = await call(target, ["pages_set_access", { opId: op(2), pageId: PAGE, access: "link-write" }]);
  return { target, url: resultOf(TOOL_SCHEMAS.pages_set_access.result, shared).url };
};

const overWay = async (way: LiveDoc["way"], ask: () => Promise<Answer>): Promise<Answer> => {
  if (way.now === "down") return failed("Unavailable");
  const answer = await ask();
  return way.now === "deaf" ? failed("Unavailable") : answer;
};

const PERSON = { kind: "viewer", subject: "vera" } as const;

/** Waits until everything on its way between the page, its host and the Store arrived. */
export const arrive = (times = 12): Promise<unknown> => inTurn(Array.from({ length: times }), settle);

const agentOf = (target: World): Pick<LiveDoc, "read" | "write"> => {
  const opIds = counter();
  return {
    read: async () => resultOf(TOOL_SCHEMAS.state_list.result, await call(target, ["state_list", { pageId: PAGE, scope: "page", collection: "blocks" }])).documents,
    write: async (ops) => (await call(target, ["state_commit", { pageId: PAGE, scope: "page", opId: op(100 + opIds()), ops }])).kind === "result",
  };
};

/** A document page in a real Store, open in the editor of a person, with an agent that writes the same page. */
export const liveDoc = async (): Promise<LiveDoc> => {
  const { target, url } = await docPage();
  const way: LiveDoc["way"] = { now: "up" };
  const [near, far] = portPair();
  const [timers, time, opIds] = [manualTimers(), { now: 0 }, counter()];
  const reported: unknown[] = [];
  const link: Link = {
    host: (request) => overWay(way, () => target.host({ ...request, principal: PERSON })),
    view: (request) => overWay(way, () => target.view({ ...request, principal: PERSON })),
  };
  const capability = { version: PROTOCOL_VERSION, ...CAPABILITY };
  serve({ url, version: 1, capability, link, on: () => {} }, { port: far, timers, id: counter("host-") });
  const report = (error: unknown): void => { reported.push(error); };
  const ports = { timers, random: () => 0.5 };
  const { state } = await connect({ ...ports, port: near, clock: { now: () => time.now }, opId: () => uuid(opIds()), report });
  if (state === undefined) throw new Error("The client has no state.");
  const limits = { ...LIMITS, maxRequestBytes: 10_000 };
  const session = createDocSession({ ...ports, state, limits, ids: counter("new-"), plugins: [] });
  const advance = (ms: number): void => {
    time.now += ms;
    timers.advance(ms);
  };
  return { session, way, ...agentOf(target), advance, reported };
};

/** A document as both a Store and an editor can have it, to compare them. */
export const same = (from: Node | readonly Stored[]): unknown => blocksOf("type" in from ? from : docOf(from));

/** Lets the person's edits reach the Store, and the Store's changes the person. */
export const rest = async ({ advance, way }: LiveDoc): Promise<void> => {
  way.now = "up";
  await inTurn(Array.from({ length: 60 }), async () => {
    advance(1000);
    await arrive();
  });
};
