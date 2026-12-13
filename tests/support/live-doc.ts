import { type Client, connect, type State } from "@agentpages/client";
import { createDocSession, docType, type DocSession } from "@agentpages/doc";
import { serve, type StoreLink } from "@agentpages/host";
import { type Answer, type Commit, type Document, METHOD_SCHEMAS, PROTOCOL_VERSION, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { counter, LOOKING, ROOM, type ManualTimers, manualTimers } from "./bridge.ts";
import { createLine, type Line, wire } from "./line.ts";
import { failed } from "./host.ts";
import { ADVERTISED, call, declaring, inTurn, op, PAGE, publishing, resultOf, share, uuid, type World, world } from "./store.ts";

/** Limits that edits of a small document reach. */
const LIMITS = { ...ADVERTISED.state, maxDocumentBytes: 4096, maxOpsPerCommit: 3, maxTreeDepth: 3, liveChanges: true };

/** It holds no request, because everything on its way arrives before the time moves on. */
const CAPABILITY = { ...ADVERTISED, limits: { ...ADVERTISED.limits, maxSchemaBytes: 100_000, maxWaitMs: 0 }, state: LIMITS };

/**
 * What the way from a person's host to the Store does. Nothing arrives while it is `down`, no answer comes back while
 * it is `deaf`, and while it is `slow` each request and each answer waits until it is let through.
 */
export type Way = "up" | "down" | "deaf" | "slow";

export interface Person {
  key: number;
  session: DocSession;
  state: State;
  way: Way;
  /** Lets through so many of what waits on the way. */
  release: (count: number) => void;
}

/** A commit the Store took, who made it, and which blocks they asked to change. */
export interface Logged {
  who: "agent" | number;
  commit: Commit;
  asked: string[];
}

export interface LiveDoc {
  people: Person[];
  log: Logged[];
  /** Is told of every commit as the Store takes it. */
  heard: { by: (logged: Logged) => void };
  /** The blocks of the page, as an agent reads them. */
  read: () => Promise<Document[]>;
  /** A commit of the agent's. Resolves with whether the Store took it. */
  write: (ops: { id: string }[]) => Promise<boolean>;
  /** The time, in milliseconds. */
  now: () => number;
  /** Moves the time on. */
  advance: (ms: number) => void;
  /** Waits until everything on its way between the pages, their hosts and the Store arrived. */
  arrive: () => Promise<void>;
  /** What callbacks of a page threw. */
  reported: unknown[];
}

interface Setting {
  line: Line;
  target: World;
  url: string;
  timers: ManualTimers;
  clock: { now: () => number };
  random: () => number;
  log: Logged[];
  heard: LiveDoc["heard"];
  reported: unknown[];
}

const docPage = async (): Promise<{ target: World; url: string }> => {
  const target = world({ config: { capability: CAPABILITY } });
  const { typeId, ...type } = docType("<p></p>");
  await call(target, ["types_publish", { ...declaring(typeId, 8), ...type }]);
  const content = { kind: "type", typeId, typeVersion: 1 };
  await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content }]);
  return { target, url: await share(target) };
};

const note = ({ log, heard }: Setting, logged: Logged): void => {
  if (log.some(({ commit }) => commit.seq === logged.commit.seq)) return;
  log.push(logged);
  heard.by(logged);
};

/** Notes the commit that a request of a person's made, if it made one. */
const noteAnswer = (setting: Setting, { who, params, answer }: { who: number; params: unknown; answer: Answer }): void => {
  const made = validate(METHOD_SCHEMAS["agentpages/state/commit"].result, answer.kind === "result" ? answer.result : undefined);
  const asked = validate(METHOD_SCHEMAS["agentpages/state/commit"].params, params);
  if (made.ok && asked.ok) note(setting, { who, commit: made.value.commit, asked: asked.value.ops.map(({ id }) => id) });
};

type Travelling = Pick<Person, "way" | "release"> & { over: (ask: () => Promise<Answer>) => Promise<Answer> };

const wayToStore = (): Travelling => {
  const held: (() => void)[] = [];
  const hold = (): Promise<void> => new Promise((resolve) => { held.push(resolve); });
  const travelling: Travelling = {
    way: "up",
    release: (count) => {
      held.splice(0, count).forEach((resolve) => { resolve(); });
    },
    over: async (ask) => {
      if (travelling.way === "down") return failed("Unavailable");
      if (travelling.way === "slow") await hold();
      const answer = await ask();
      if (travelling.way === "slow") await hold();
      return travelling.way === "deaf" ? failed("Unavailable") : answer;
    },
  };
  return travelling;
};

const linkOf = (setting: Setting, { key, over }: Travelling & { key: number }): StoreLink => {
  const principal = { kind: "viewer", subject: `viewer-${String(key)}` } as const;
  return {
    host: (request) => over(() => setting.line.ask(() => setting.target.host({ ...request, principal }))),
    view: (request) =>
      over(async () => {
        const answer = await setting.line.ask(() => setting.target.view({ ...request, principal }));
        noteAnswer(setting, { who: key, params: request.params, answer });
        return answer;
      }),
  };
};

const stateOf = ({ state }: Client): State => {
  if (state === undefined) throw new Error("The client has no state.");
  return state;
};

const join = async (setting: Setting, key: number): Promise<Person> => {
  const { url, timers, random, clock } = setting;
  const way = wayToStore();
  const [near, far] = wire();
  const capability = { version: PROTOCOL_VERSION, ...CAPABILITY };
  serve({ url, viewId: uuid(700 + key), version: 1, capability, access: "write", link: linkOf(setting, Object.assign(way, { key })), on: () => {} }, { port: far, timers, now: timers.now, sight: LOOKING, places: ROOM, random, id: counter(`host-${String(key)}-`) });
  const opIds = counter();
  const report = (error: unknown): void => { setting.reported.push(error); };
  const state = stateOf(await connect({ timers, random, clock, port: near, opId: () => uuid(1000 * (key + 1) + opIds()), report }));
  const limits = { ...LIMITS, maxRequestBytes: 10_000 };
  const session = createDocSession({ timers, random, state, limits, access: "write", ids: counter(`new-${String(key)}-`), plugins: [] });
  return Object.assign(way, { key, session, state });
};

const listed = async (target: World, cursor?: string): Promise<Document[]> => {
  const answer = await call(target, ["state_list", { pageId: PAGE, scope: "page", collection: "blocks", ...(cursor === undefined ? {} : { cursor }) }]);
  const { documents, nextCursor } = resultOf(TOOL_SCHEMAS.state_list.result, answer);
  return nextCursor === undefined ? documents : [...documents, ...(await listed(target, nextCursor))];
};

const writeAs = (setting: Setting): LiveDoc["write"] => {
  const opIds = counter();
  return async (ops) => {
    const request: [string, unknown] = ["state_commit", { pageId: PAGE, scope: "page", opId: op(100 + opIds()), ops }];
    const answer = await setting.line.ask(() => call(setting.target, request));
    if (answer.kind !== "result") return false;
    const { commit } = resultOf(TOOL_SCHEMAS.state_commit.result, answer);
    note(setting, { who: "agent", commit, asked: ops.map(({ id }) => id) });
    return true;
  };
};

export interface Company {
  people: number;
  random: () => number;
}

/** A document page in a real Store, open in the editors of some people, with an agent that writes the same page. */
export const liveDoc = async ({ people, random }: Company): Promise<LiveDoc> => {
  const time = { now: 1_000_000 };
  const setting: Setting = { ...(await docPage()), line: createLine(), timers: manualTimers(), clock: { now: () => time.now }, random, log: [], heard: { by: () => {} }, reported: [] };
  const joined = await inTurn(Array.from({ length: people }, (_, key) => key), (key) => join(setting, key));
  const advance = (ms: number): void => {
    time.now += ms;
    setting.target.driver.advance(ms);
    setting.timers.advance(ms);
  };
  return { people: joined, log: setting.log, heard: setting.heard, read: () => listed(setting.target), write: writeAs(setting), now: setting.clock.now, advance, arrive: setting.line.quiet, reported: setting.reported };
};

/** Lets everyone's edits reach the Store, and the Store's changes everyone. */
export const rest = async ({ advance, arrive, people }: LiveDoc, rounds: number): Promise<void> => {
  people.forEach((person) => { person.way = "up"; });
  await inTurn(Array.from({ length: rounds }), async () => {
    people.forEach(({ release }) => { release(Infinity); });
    advance(1000);
    await arrive();
  });
};
