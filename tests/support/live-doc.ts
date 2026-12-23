import { connect, type Files, type Frames, type Identity, type State } from "@agentpages/client";
import { type Serving, type StoreLink, serve } from "@agentpages/host";
import { BODY, MAIN, proseModel } from "@agentpages/prose";
import { PROSE, type Answer, PROTOCOL_VERSION, TOOL_SCHEMAS, type ViewRequest } from "@agentpages/protocol";
import { type Body, bodyOf } from "./body.ts";
import { counter, LOOKING, ROOM, type ManualTimers, manualTimers } from "./bridge.ts";
import { docTypeOf } from "./doc-type.ts";
import { failed } from "./host.ts";
import { createLine, type Line, wire } from "./line.ts";
import { ADVERTISED, call, declaring, HTML, inTurn, PAGE, publishing, resultOf, share, uuid, type World, world } from "./store.ts";

/** It holds no request, because everything on its way arrives before the time moves on. */
const capabilityOf = (maxUpdateBytes: number) => ({
  ...ADVERTISED,
  limits: { ...ADVERTISED.limits, maxSchemaBytes: 100_000, maxWaitMs: 0, syncIntervalMs: 1000 },
  state: { maxDocumentBytes: 1024, maxUpdateBytes, maxLiveBytes: 1_000_000, maxOpsPerCommit: 10, liveChanges: true, models: [PROSE] },
});

/**
 * What the way from a person's host to the Store does. Nothing arrives while it is `down`, and no answer comes back while
 * it is `deaf`. When it is `behind`, the Store no longer has the commits the person missed.
 */
export type Way = "up" | "down" | "deaf" | "behind";

/** What a person opens the document with. */
interface Tools {
  /** Which of the people it is. */
  key: number;
  state: State;
  identity: Identity;
  /** The files of the page. */
  files: Files;
  /** Other pages to show, where the host can open them. */
  frames?: Frames;
  timers: ManualTimers;
  random: () => number;
}

export interface Person<T> {
  opened: T;
  way: Way;
}

export interface LiveDoc<T> {
  target: World;
  people: Person<T>[];
  /** The text of a tab in the Store, of the first without one. Nothing when there is none. */
  stored: (tab?: string) => Promise<Body | undefined>;
  /** Lets some time pass, and everything on its way arrive. */
  pass: (ms: number) => Promise<void>;
  /** Lets everyone's edits reach the Store, and everyone else. */
  rest: () => Promise<void>;
  /** What callbacks of a page threw. */
  reported: unknown[];
}

interface Setting {
  capability: ReturnType<typeof capabilityOf>;
  target: World;
  url: string;
  line: Line;
  timers: ManualTimers;
  clock: { now: () => number };
  random: () => number;
  reported: unknown[];
  opening?: Serving["open"];
}

const docPage = async (capability: Setting["capability"]): Promise<Pick<Setting, "target" | "url">> => {
  const target = world({ ports: { models: new Map([[PROSE, proseModel]]) }, config: { capability } });
  const { typeId, ...type } = docTypeOf(HTML);
  await call(target, ["types_publish", { ...declaring(typeId, 8), ...type }]);
  await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId, typeVersion: 1 } }]);
  return { target, url: await share(target) };
};

/** Sends a request of a person's over their way to the Store. */
const over = async ({ way }: Pick<Person<unknown>, "way">, { method, ask }: { method?: string; ask: () => Promise<Answer> }): Promise<Answer> => {
  if (way === "down") return failed("Unavailable");
  if (way === "behind" && method === "agentpages/state/commits") return failed("ResyncRequired");
  const answer = await ask();
  return way === "deaf" ? failed("Unavailable") : answer;
};

/** Notes what the Store would never take: an editor sends nothing like it. */
const noted = async ({ reported }: Setting, asked: Promise<Answer>): Promise<Answer> => {
  const answer = await asked;
  if (answer.kind === "failure" && answer.failure.error === "InvalidParams") reported.push(answer.failure.message);
  return answer;
};

const linkOf = (setting: Setting, { viewer, travel }: { viewer: number; travel: Pick<Person<unknown>, "way"> }): StoreLink => {
  const { target, line } = setting;
  const principal = { kind: "viewer", subject: `viewer-${viewer}`, name: `Person ${viewer}` } as const;
  return {
    host: (request) => over(travel, { ask: () => line.ask(() => target.host({ ...request, principal })) }),
    view: (request: ViewRequest) => over(travel, { method: request.method, ask: () => line.ask(() => noted(setting, target.view({ ...request, principal }))) }),
  };
};

const join = async <T>(setting: Setting, { key, viewer, open }: { key: number; viewer: number; open: (tools: Tools) => T }): Promise<Person<T>> => {
  const { url, timers, random, clock, opening } = setting;
  const travel: Pick<Person<T>, "way"> = { way: "up" };
  const [near, far] = wire();
  const capability = { version: PROTOCOL_VERSION, ...setting.capability };
  serve({ url, viewId: uuid(700 + key), version: 1, capability, access: "write", link: linkOf(setting, { viewer, travel }), on: () => {}, ...(opening === undefined ? {} : { open: opening }) }, { port: far, timers, now: timers.now, sight: LOOKING, places: ROOM, random, id: counter(`host-${key}-`) });
  const opIds = counter();
  const report = (error: unknown): void => { setting.reported.push(error); };
  const { state, identity, files, frames } = await connect({ timers, random, clock, port: near, opId: () => uuid(1000 * (key + 1) + opIds()), report });
  if (state === undefined || identity === undefined || files === undefined) throw new Error("The client has no state, no identity or no files.");
  return Object.assign(travel, { opened: open({ key, state, identity, files, timers, random, ...(frames === undefined ? {} : { frames }) }) });
};

const storedIn = async (target: World, tab: string): Promise<Body | undefined> => {
  const answer = await call(target, ["state_get", { pageId: PAGE, scope: "page", collection: BODY, id: tab }]);
  const { state } = resultOf(TOOL_SCHEMAS.state_get.result, answer);
  return state === undefined ? undefined : bodyOf(state);
};

export interface Company<T> {
  /** The viewer who has each page open. The same one twice has it open in two tabs. */
  viewers: readonly number[];
  random: () => number;
  open: (tools: Tools) => T;
  /** The most bytes of an update that the Store takes. */
  maxUpdateBytes?: number;
  /** How the hosts of the people open other pages to show in frames. Without it, they show none. */
  opening?: Serving["open"];
}

/** A document page in a real Store, open in the hosts of some people. */
export const liveDoc = async <T>({ viewers, random, open, opening, maxUpdateBytes = 100_000 }: Company<T>): Promise<LiveDoc<T>> => {
  const time = { now: 1_000_000 };
  const capability = capabilityOf(maxUpdateBytes);
  const setting: Setting = { capability, ...(await docPage(capability)), line: createLine(), timers: manualTimers(), clock: { now: () => time.now }, random, reported: [], ...(opening === undefined ? {} : { opening }) };
  const joined = await inTurn([...viewers.entries()], ([key, viewer]) => join(setting, { key, viewer, open }));
  const pass = async (ms: number): Promise<void> => {
    await setting.line.quiet();
    time.now += ms;
    setting.target.driver.advance(ms);
    setting.timers.advance(ms);
    await setting.line.quiet();
  };
  const rest = async (): Promise<void> => {
    joined.forEach((person) => { person.way = "up"; });
    await inTurn(Array.from({ length: 12 }, () => 1100), pass);
  };
  await rest();
  return { target: setting.target, people: joined, stored: (tab = MAIN) => storedIn(setting.target, tab), pass, rest, reported: setting.reported };
};
