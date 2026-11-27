import { type Client, type ClientPorts, connect, type Follower, type Following, type State } from "@agentpages/client";
import {
  type Commit,
  type Document,
  type ErrorName,
  EXTENSION_ID,
  failure,
  type HostCapability,
  MCP_APPS_VERSION,
  toJsonRpcError,
  UI_INITIALIZE,
} from "@agentpages/protocol";
import { expect } from "vitest";
import { counter, type ManualTimers, manualTimers, scriptedPort } from "./bridge.ts";
import { type FakeHost, fakeHost, type Heard } from "./fake-host.ts";
import { uuid } from "./store.ts";

export const FEATURES: Required<Pick<HostCapability, "state" | "identity" | "files">> = {
  state: { maxDocumentBytes: 1024, maxOpsPerCommit: 10, maxTreeDepth: 8, liveChanges: true },
  identity: {},
  files: { maxFileBytes: 1024 },
};

/** Limits that differ from one another, so a test tells which one the client used. */
export const CAPABILITY: HostCapability = {
  version: "0.1",
  limits: {
    requestTimeoutMs: 1000,
    syncIntervalMs: 5000,
    exportTimeoutMs: 7000,
    maxHtmlBytes: 1024,
    maxSchemaBytes: 1024,
    opRetentionSeconds: 60,
    commitRetentionSeconds: 600,
    maxThreadEntries: 10,
  },
  ...FEATURES,
};

export const TIMEOUT_MS: number = CAPABILITY.limits.requestTimeoutMs;
export const SYNC_MS: number = CAPABILITY.limits.syncIntervalMs;
export const RETENTION_MS: number = CAPABILITY.limits.opRetentionSeconds * 1000;

/** What `random` returns in a bench: retry `n` waits `RETRY_WAITS_MS[n]` beyond any `retryAfterMs`. */
const RANDOM = 0.5;
export const FIRST_WAIT_MS = 125;
export const SECOND_WAIT_MS = 250;
export const RETRY_WAITS_MS: number[] = [FIRST_WAIT_MS, SECOND_WAIT_MS, 500, 1000, 2000];

export const COMMIT = "agentpages/state/commit";
export const COMMITS = "agentpages/state/commits";
export const COMMITTED = "agentpages/state/committed";
export const LIST = "agentpages/state/list";

interface ManualClock {
  now(): number;
  advance(ms: number): void;
}

export interface Bench {
  ports: ClientPorts;
  host: FakeHost;
  timers: ManualTimers;
  clock: ManualClock;
}

/** A view's ports and the fake host at their other end. Time moves only when a test moves it. */
const bench = (): Bench => {
  const { port, peer } = scriptedPort();
  const timers = manualTimers();
  const time = { now: 1000 };
  const clock: ManualClock = {
    now: () => time.now,
    advance: (ms) => {
      time.now += ms;
    },
  };
  const ops = counter();
  return { ports: { port, timers, clock, random: () => RANDOM, opId: () => uuid(ops()) }, host: fakeHost(peer), timers, clock };
};

export const initialized = (capability: unknown): unknown => ({
  protocolVersion: MCP_APPS_VERSION,
  hostInfo: { name: "fake-host", version: "1.0.0" },
  hostCapabilities: { experimental: { [EXTENSION_ID]: capability } },
  hostContext: {},
});

export interface Opening extends Bench {
  connecting: Promise<Client>;
  /** The view's `ui/initialize`, not answered yet. */
  opening: Heard;
}

/** A client that sent `ui/initialize` and waits for the answer. */
export const opening = async (): Promise<Opening> => {
  const made = bench();
  const connecting = connect(made.ports);
  const heard = await made.host.next();
  expect(heard.method).toBe(UI_INITIALIZE);
  return { ...made, connecting, opening: heard };
};

/** Answers `ui/initialize` as a host that advertises `capability`. */
export const admit = (made: Opening, capability: unknown = CAPABILITY): Promise<void> =>
  made.host.reply(made.opening, { result: initialized(capability) });

export interface Connected extends Bench {
  client: Client;
}

/** A client that finished its handshake with a host that advertises `capability`. */
export const connected = async (capability: HostCapability = CAPABILITY): Promise<Connected> => {
  const made = await opening();
  await admit(made, capability);
  const client = await made.connecting;
  await made.host.next();
  return { ...made, client };
};

/** What a view at rest, or torn down, has: nothing sent that a test did not read, no timer waiting, none cancelled too late. */
export const AT_REST: { unread: Heard[]; timers: number[] } = { unread: [], timers: [0, 0] };

const restOf = ({ host, timers }: Bench): typeof AT_REST => ({
  unread: host.held(),
  timers: [timers.waiting(), timers.staleCancels()],
});

/** The rest of a view that still answers, once it has handled all that was sent to it. */
export const rest = async (made: Bench): Promise<typeof AT_REST> => {
  await made.host.unread();
  return restOf(made);
};

/** The rest of a view that was torn down, or never connected, once everything on its way arrived. */
export const restAfterEnd = async (made: Bench): Promise<typeof AT_REST> => {
  await later();
  return restOf(made);
};

/** Refuses the view's next request of `method` as unavailable, then lets `wait` pass. */
export const bounce = async ({ host, timers }: Bench, [method, wait]: [string, number]): Promise<void> => {
  await host.refuse(method, failed("Unavailable"));
  await host.unread();
  timers.advance(wait);
};

/** Refuses the view's request of `method` as unavailable through every attempt (REL-13). */
export const exhaust = (made: Bench, method: string): Promise<unknown> =>
  inTurn([...RETRY_WAITS_MS, 0], (wait) => bounce(made, [method, wait]));

/** What a follower is told of commits without changes it follows. */
export const applied = (...seqs: number[]): unknown[] => seqs.map((seq) => ["apply", seq, []]);

export interface WithState extends Connected {
  state: State;
}

export const withState = async (): Promise<WithState> => {
  const made = await connected();
  if (made.client.state === undefined) throw new Error("The client has no state.");
  return { ...made, state: made.client.state };
};

/** The JSON-RPC error of a failure of the spec. */
export const failed = (error: Exclude<ErrorName, "RateLimited">): unknown =>
  toJsonRpcError(failure({ error, requestId: "host-request", message: `${error}.` }));

export const rateLimited = (retryAfterMs: number): unknown =>
  toJsonRpcError(failure({ error: "RateLimited", requestId: "host-request", message: "Slow down.", retryAfterMs }));

export const AT = "2026-01-01T00:00:00.000Z";

/** The collection and id of `labels/x`, or of `a`, which is in `tasks`. */
const placeOf = (path: string): { collection: string; id: string } => {
  const [first = "", second] = path.split("/");
  return second === undefined ? { collection: "tasks", id: first } : { collection: first, id: second };
};

export const doc = (path: string, revision: number): Document => ({
  ...placeOf(path),
  data: { revision },
  revision,
  updatedAt: AT,
  updatedBy: { kind: "agent" },
});

export const change = (path: string, revision: number): Commit["changes"][number] => ({
  ...placeOf(path),
  revision,
  document: doc(path, revision),
});

export const commitOf = (seq: number, changes: Commit["changes"] = []): Commit => ({
  seq,
  opId: uuid(1000 + seq),
  at: AT,
  by: { kind: "agent" },
  changes,
});

/** What a call resolves with when its request was never sent, or the view was torn down before an answer. */
export const NOT_SENT: unknown = { ok: false, fault: { kind: "not-sent" } };

const PENDING = "pending";

/** What a promise resolved with, or `pending`, once the view has handled all that was sent to it. */
export const stateOf = async <T>({ host }: Bench, promise: Promise<T>): Promise<T | typeof PENDING> => {
  await host.unread();
  return Promise.race([promise, Promise.resolve<typeof PENDING>(PENDING)]);
};

/** Runs `step` for each item, one after the other. */
export const inTurn = <T>(items: T[], step: (item: T) => Promise<unknown>): Promise<unknown> =>
  items.reduce<Promise<unknown>>(async (before, item) => {
    await before;
    await step(item);
  }, Promise.resolve());

/** Lets the view's request of `method` go unanswered through every attempt (REL-13), and returns those requests. */
export const starve = async (made: Bench, method: string): Promise<Heard[]> => {
  const requests: Heard[] = [];
  await inTurn([...RETRY_WAITS_MS, 0], async (wait) => {
    const heard = await made.host.next();
    expect(heard.method).toBe(method);
    requests.push(heard);
    made.timers.advance(TIMEOUT_MS);
    await made.host.unread();
    made.timers.advance(wait);
  });
  return requests;
};

const nameOf = ({ collection, id, revision }: { collection: string; id: string; revision: number }): string =>
  `${collection}/${id}@${String(revision)}`;

/** A follower that keeps what it is told, in order. */
export const recorder = (): { follower: Follower; told: unknown[] } => {
  const told: unknown[] = [];
  return {
    told,
    follower: {
      reset: (documents) => {
        told.push(["reset", documents.map(nameOf)]);
      },
      apply: (commit) => {
        told.push(["apply", commit.seq, commit.changes.map(nameOf)]);
      },
      current: (current) => {
        told.push(["current", current]);
      },
    },
  };
};

/** Lets every microtask and message already on its way arrive. For a view that no longer answers. */
export const later = (): Promise<unknown> =>
  inTurn([1, 2, 3], () => new Promise((resolve) => { setImmediate(resolve); }));

export const TASKS: Following = { scope: "page", collections: ["tasks"] };

export interface Followed extends WithState {
  told: unknown[];
  stop: () => void;
}

/** A view that began to follow `tasks`: its first list is not answered yet. */
export const following = async (): Promise<Followed> => {
  const made = await withState();
  const { follower, told } = recorder();
  return { ...made, told, stop: made.state.follow(TASKS, follower) };
};

/** A view that follows `tasks`: it listed document `a` at revision 1 and `seq` 5, and its first `commits` found nothing new. */
export const followed = async (): Promise<Followed> => {
  const made = await following();
  const { told } = made;
  await made.host.answer(LIST, { documents: [doc("a", 1)], seq: 5 });
  await made.host.answer(COMMITS, { commits: [], seq: 5 });
  await made.host.unread();
  told.length = 0;
  return made;
};

/** Sends the view an `agentpages/state/committed` notification. */
export const committed = ({ host }: Bench, params: unknown): Promise<void> =>
  host.send({ jsonrpc: "2.0", method: COMMITTED, params });
