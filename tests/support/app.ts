import { type Answer, browserTimers, TOOL_SCHEMAS } from "@agentpages/protocol";
import { createMemoryPresences, createMemoryStorage, createMemoryWake, unlimited } from "@agentpages/server";
import { SESSION_SCHEME } from "@agentpages/shell";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { type App, CAPABILITY, HOLD_LIMITS, open, type OpenedView, type Options, tokenAuthenticator, type TokenUser } from "@agentpages/cli";
import { randomUUID } from "node:crypto";
import { isObject } from "./json.ts";
import { fakeProcess, type FakeProcess } from "./render-process.ts";
import { HTML, op, PAGE, resultOf, START } from "./store.ts";

export const ORIGIN = "http://localhost:4747";

export const KEY = "a-key-of-the-server-that-nobody-can-guess";

export const ALICE: TokenUser = { subject: "alice", name: "Alice", token: "token-of-alice-that-nobody-can-guess" };

/** Another person, who runs the same Store under the same key. */
export const BOB: TokenUser = { subject: "bob", name: "Bob", token: "token-of-bob-that-nobody-can-guess" };

export const ASSETS: Options["assets"] = { shellJs: "shell()", shellCss: "main { color: red }", signinJs: "signin()", renderJs: "render()" };

/** A process that ends at once: after it said that its browser runs, or after it wrote why none does. */
export const startedProcess = (complaint?: string): FakeProcess => {
  const child = fakeProcess([], complaint);
  setImmediate(() => {
    if (complaint === undefined) child.say({ kind: "ready" });
    child.end();
  });
  return child;
};

export interface Server {
  app: App;
  options: Options;
  /** The token of the one user it knows. */
  token: string;
  /** Everything logged, oldest first. */
  logs: unknown[];
  clock: { time: number };
}

/** A server over memory, whose clock stands still. Its one user is `user`. */
export const started = async ({ user = ALICE, ...changed }: Partial<Options> & { user?: TokenUser } = {}): Promise<Server> => {
  const clock = { time: START };
  const logs: unknown[] = [];
  const logger: Options["logger"] = {
    log: (record) => {
      logs.push(record);
    },
  };
  const parts = { storage: createMemoryStorage(), wake: createMemoryWake(), presences: createMemoryPresences({ timers: browserTimers, id: randomUUID }), holds: HOLD_LIMITS, authenticator: tokenAuthenticator(user), capability: CAPABILITY, limiter: unlimited, logger };
  const options: Options = { ...parts, origin: ORIGIN, key: KEY, clock: { now: () => clock.time }, assets: ASSETS, types: [], ...changed };
  return { app: await open(options), options, token: user.token, logs, clock };
};

export interface Post {
  path: string;
  body: unknown;
  headers?: Record<string, string>;
  /** The origin the request is sent to. */
  to?: string;
}

/** A POST as the shell makes one, whose headers a test may change. An empty one is left out. */
export const post = (app: App, { path, body, headers = {}, to = ORIGIN }: Post): Promise<Response> => {
  const all = Object.entries({ origin: ORIGIN, "content-type": "application/json", ...headers }).filter(([, value]) => value !== "");
  return app.fetch(new Request(`${to}${path}`, { method: "POST", headers: all, body: typeof body === "string" ? new TextEncoder().encode(body) : JSON.stringify(body) }));
};

/** The address of the view that a frame opens. */
export const viewAt = (src: string): string => src.replace("/frame#", "/frame/");

/** A GET of a page, or of the view that a frame opens, which may carry the `Authorization` of a browser. */
export const get = (app: App, [url, authorization]: [string, string?]): Promise<Response> =>
  app.fetch(new Request(viewAt(url), { headers: authorization === undefined ? {} : { authorization } }));

/** The session of whoever signs in with the token of a server. */
export const sessionOf = async ({ app, token }: Server): Promise<string> => {
  const body: unknown = await (await post(app, { path: "/signin", body: { token } })).json();
  return String(isObject(body) ? body.session : undefined);
};

/** The `Authorization` of a signed-in browser. */
export const signIn = async (server: Server): Promise<string> => `${SESSION_SCHEME} ${await sessionOf(server)}`;

const isAnswer = (value: unknown): value is Answer => isObject(value) && ["result", "failure", "unknown-method"].includes(String(value.kind));

/** The `Answer` of a response. */
export const answerOf = async (response: Response): Promise<Answer> => {
  const body: unknown = await response.json();
  if (!isAnswer(body)) throw new Error(`Expected an Answer, got ${JSON.stringify(body)}`);
  return body;
};

const isOpened = (value: unknown): value is OpenedView => isObject(value) && typeof value.src === "string";

export interface Viewing {
  url: string;
  /** The `Authorization` of a signed-in viewer. */
  authorization?: string;
  /** The main origin of the deployment, when it is not `ORIGIN`. */
  to?: string;
  /** The frame origin of the view that shows the page in a frame of its own. */
  within?: string;
}

/** What `/open` answers a viewer. */
export const opening = async (app: App, { url, authorization = "", to = ORIGIN, within }: Viewing): Promise<Answer> =>
  answerOf(await post(app, { path: "/open", body: { url, requestId: "request", ...(within === undefined ? {} : { within }) }, headers: { authorization, origin: to }, to }));

/** A page opened for a viewer who may read it. */
export const opened = async (app: App, viewing: Viewing): Promise<OpenedView> => {
  const answer = await opening(app, viewing);
  if (answer.kind !== "result" || !isOpened(answer.result)) throw new Error(`Expected an opened page, got ${JSON.stringify(answer)}`);
  return answer.result;
};

export type Revision = "2025-11-25" | "2026-07-28";

/** The SDK's own client, as the agent of a server's user. */
export const agentOf = async ({ app, options, token }: Server, revision: Revision = "2026-07-28"): Promise<Client> => {
  const transport = new StreamableHTTPClientTransport(new URL(`${options.origin}/mcp`), {
    fetch: (url, init) => app.fetch(new Request(url, init)),
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "agent", version: "1.0.0" }, revision === "2026-07-28" ? { versionNegotiation: { mode: "auto" } } : {});
  await client.connect(transport);
  return client;
};

const down = (): Promise<never> => Promise.reject(new Error("The storage is down."));

/** A storage that does not answer. */
export const DOWN: Options["storage"] = { transact: down, get: down, getMany: down, scan: down };

/** A tool call of the agent of a server's user. */
export const called = async (server: Server, [name, input]: [string, Record<string, unknown>]): Promise<unknown> => {
  const client = await agentOf(server);
  return (await client.callTool({ name, arguments: input })).structuredContent;
};

export interface Published {
  pageId?: string;
  baseVersion?: number;
  content?: Record<string, unknown>;
  /** The access the page is given. It stays private without one. */
  access?: string;
}

/** Publishes a page as the agent, and resolves with its link. */
export const published = async (server: Server, { pageId = PAGE, baseVersion = 0, content = {}, access }: Published = {}): Promise<string> => {
  const page = await called(server, ["pages_publish", { opId: op(baseVersion + 1), pageId, baseVersion, title: "Page", content: "kind" in content ? content : { kind: "html", html: HTML, ...content } }]);
  const shared = access === undefined ? page : await called(server, ["pages_set_access", { opId: op(99), pageId, access }]);
  return resultOf(TOOL_SCHEMAS.pages_publish.result, { kind: "result", result: shared }).url;
};

/** The policy of a page that asks for nothing. */
export const POLICY =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' data: blob:; connect-src 'self'; frame-src http://*.localhost:4747; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors http://localhost:4747";

/** A server with a page anyone with the link may read, opened. */
export const shown = async (content: Record<string, unknown> = {}): Promise<{ server: Server; url: string; src: string }> => {
  const server = await started();
  const url = await published(server, { access: "link-read", content });
  return { server, url, src: (await opened(server.app, { url })).src };
};

/** What a server says to a request that is not for it. */
export const wrongHost = (origin: string, requested: string): string =>
  `This server answers at ${origin}, and this request is for ${requested}. Open ${origin}. Behind a proxy, the origin of the server is the address people open, and the proxy passes on the Host header as it came.\n`;
