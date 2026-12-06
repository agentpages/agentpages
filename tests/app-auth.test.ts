import { createHmac } from "node:crypto";
import { type App, open, SESSION_SCHEME, SESSION_STORAGE_KEY, tokenAuthenticator } from "agentpages";
import { expect, test } from "vitest";
import { ALICE, answerOf, BOB, get, opened, opening, ORIGIN, post, published, type Server, sessionOf, signIn, started, type Viewing } from "./support/app.ts";
import { COMMIT, committing, errorOf, op, PAGE, put, uuid, viewerId } from "./support/store.ts";

/** The server of alice, and one of bob over the same Store. */
const both = async (): Promise<{ alice: Server; bob: Server }> => {
  const alice = await started();
  return { alice, bob: await started({ storage: alice.options.storage, secrets: BOB }) };
};

const derived = (key: string, purpose: string): string => createHmac("sha256", key).update(purpose).digest("base64url");

test("[SEC-3] signing in answers a session that neither the token nor the key tells, and no cookie", async () => {
  const { app } = await started();
  const response = await post(app, { path: "/signin", body: { token: ALICE.token } });
  const session = derived(ALICE.key, `session ${ALICE.token}`);

  expect(response.status).toBe(200);
  expect(response.headers.has("set-cookie")).toBe(false);
  await expect(response.json()).resolves.toStrictEqual({ session });
  expect([ALICE.token, ALICE.key]).not.toContain(session);
});

const OTHER = "another-secret-that-nobody-can-guess";

test("[SEC-3] a session depends on the token and on the key", async () => {
  const servers = [await started(), await started(), await started({ secrets: { ...ALICE, token: OTHER } }), await started({ secrets: { ...ALICE, key: OTHER } })];
  const sessions = await Promise.all(servers.map(sessionOf));

  expect(sessions[0]).toMatch(/^[A-Za-z0-9_-]{43}$/u);
  expect(sessions[1]).toBe(sessions[0]);
  expect(new Set(sessions).size).toBe(3);
});

const identified = (app: App, { url, authorization = "" }: Viewing): Promise<Response> =>
  post(app, { path: "/view", body: { method: "agentpages/identity/get", params: {}, url, requestId: "request" }, headers: { authorization } });

test("[IDENT-3] a new token ends every session, and leaves the id of a viewer as it was", async () => {
  const server = await started();
  const url = await published(server);
  const [old, renewed] = [await signIn(server), await started({ storage: server.options.storage, secrets: { ...ALICE, token: OTHER } })];
  const viewer = { id: viewerId({ subject: "user:alice", pageId: PAGE, key: derived(ALICE.key, "actor") }), name: "Alice" };
  const before = await identified(server.app, { url, authorization: old });
  const stale = await identified(renewed.app, { url, authorization: old });
  const after = await identified(renewed.app, { url, authorization: await signIn(renewed) });

  expect(stale.status).toBe(401);
  await expect(Promise.all([before, after].map(answerOf))).resolves.toStrictEqual([
    { kind: "result", result: { viewer } },
    { kind: "result", result: { viewer } },
  ]);
});

test("the sign-in page keeps a session where the README says", () => {
  expect([SESSION_STORAGE_KEY, SESSION_SCHEME]).toStrictEqual(["agentpages.session", "Session"]);
});

test.each([["wrong"], [""], [`${ALICE.token}x`], [ALICE.token.slice(0, -1)]])("the token '%s' signs nobody in", async (token) => {
  const { app } = await started();
  const response = await post(app, { path: "/signin", body: { token } });

  expect(response.status).toBe(401);
  expect(response.headers.has("set-cookie")).toBe(false);
});

test("the sign-in page runs the sign-in script and nothing of the request", async () => {
  const { app } = await started();
  const response = await get(app, [`${ORIGIN}/signin`]);
  const html = await response.text();

  expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(html).toBe(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sign in</title><script type="module" src="/assets/signin.js"></script></head><body><p role="status">Signing in.</p></body></html>',
  );
});

const PATHS = ["/open", "/host", "/view"];

/** A request the shell makes of `url`, whichever path it posts it to. */
const asked = (url: string): Record<string, unknown> => ({ url, requestId: "request", operation: "pages_heads", input: { url }, method: "agentpages/identity/get", params: {} });

const FORGERIES: [string, (session: string) => string][] = [
  ["of no scheme", (session) => session],
  ["of another scheme", (session) => `Bearer ${session}`],
  ["of no session", () => "Session "],
  ["that is cut short", (session) => `Session ${session.slice(0, -1)}`],
  ["that goes on", (session) => `Session ${session}x`],
  ["in other letters", (session) => `Session ${session.toLowerCase()}`],
  ["that is the token", () => `Session ${ALICE.token}`],
  ["of an agent", () => `Bearer ${ALICE.token}`],
];

test.each(PATHS.flatMap((path) => FORGERIES.map(([what, forge]) => ({ path, what, forge }))))("[SEC-3] $path refuses a proof $what with 401, and never takes it for an anonymous viewer", async ({ path, forge }) => {
  const server = await started();
  const url = await published(server, { access: "link-write" });
  const before = server.logs.length;
  const response = await post(server.app, { path, body: asked(url), headers: { authorization: forge(await sessionOf(server)) } });

  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toBe("Session");
  expect(server.logs.slice(before)).toMatchObject([{ route: "other" }, { source: "http", status: 401 }]);
});

test.each(["Session", "session", "SESSION"])("the scheme %s is one of a session", async (scheme) => {
  const server = await started();
  const url = await published(server);

  await expect(opened(server.app, { url, authorization: `${scheme} ${await sessionOf(server)}` })).resolves.toMatchObject({ visitor: "viewer" });
});

test("[SEC-3] a cookie proves nothing, and no response sets one", async () => {
  const server = await started();
  const session = await sessionOf(server);
  const [own, shared] = [await published(server), await published(server, { pageId: uuid(2), access: "link-read" })];
  const cookie = `agentpages=${session}; agentpages.session=${session}; Session=${session}; __Host-agentpages=${session}`;
  const responses = [own, shared].map((url) => post(server.app, { path: "/open", body: asked(url), headers: { cookie } }));
  const all = [...(await Promise.all(responses)), await identified(server.app, { url: shared }), await get(server.app, [shared]), await get(server.app, [`${ORIGIN}/signin`])];

  expect(all.filter(({ headers }) => headers.has("set-cookie"))).toStrictEqual([]);
  await expect(Promise.all(all.slice(0, 2).map(answerOf))).resolves.toMatchObject([{ failure: { error: "Forbidden" } }, { result: { visitor: "anonymous" } }]);
});

test.each([["token"], ["key"]])("a %s short enough to guess is refused", async (name) => {
  const { options } = await started();
  const short = { ...ALICE, [name]: "x".repeat(31) };
  const enough = { ...ALICE, [name]: "x".repeat(32) };

  expect(() => tokenAuthenticator(short)).toThrow("token and key must be at least 32 characters.");
  await expect(open({ ...options, secrets: short })).rejects.toThrow(RangeError);
  expect(tokenAuthenticator(enough)).toBeTypeOf("object");
});

test("a token authenticator knows one person, as an agent and as a viewer", async () => {
  const server = await started();
  const authenticator = tokenAuthenticator(ALICE);
  const request = new Request(`${ORIGIN}/`, { headers: { authorization: `Bearer ${ALICE.token}` } });
  const browser = new Request(`${ORIGIN}/`, { headers: { authorization: await signIn(server) } });

  await expect(authenticator.agent(request)).resolves.toStrictEqual({ kind: "agent", subject: "alice" });
  await expect(authenticator.visitor(browser)).resolves.toStrictEqual({ kind: "viewer", subject: "alice", name: "Alice" });
  await expect(authenticator.respond(request)).resolves.toBeUndefined();
});

test("[ACCESS-3] the owner reads and writes a private page in a browser, under any link of it, and nobody else does", async () => {
  const { alice, bob } = await both();
  const url = await published(alice);
  const stale = `${ORIGIN}/p/${PAGE}/an-old-secret`;
  const viewers: [Server, string][] = [[alice, await signIn(alice)], [alice, ""], [bob, await signIn(bob)]];
  const errors = viewers.map(async ([{ app }, authorization]) => [errorOf(await opening(app, { url, authorization })), errorOf(await opening(app, { url: stale, authorization }))]);

  await expect(Promise.all(errors)).resolves.toStrictEqual([
    [undefined, undefined],
    ["Forbidden", "Forbidden"],
    ["Forbidden", "Forbidden"],
  ]);
});

const FILE = { opId: op(20), id: "file", name: "a.txt", mimeType: "text/plain", blob: "" };

const readsAndWrites = (url: string): Record<string, [string, Record<string, unknown>][]> => ({
  read: [
    ["/view", { method: "agentpages/state/get", params: { scope: "page", collection: "tasks", id: "a" }, url }],
    ["/view", { method: "agentpages/files/list", params: {}, url }],
    ["/host", { operation: "comments_list", input: { url } }],
    ["/host", { operation: "pages_heads", input: { url } }],
  ],
  write: [
    ["/view", { method: COMMIT, params: committing(21, [put("a")]), url }],
    ["/view", { method: "agentpages/files/put", params: FILE, url }],
    ["/host", { operation: "comments_start", input: { opId: op(22), url, body: "Hello" } }],
  ],
});

interface Trying {
  url: string;
  authorization: string;
  kind: "read" | "write";
}

const tried = ({ app }: Server, { url, authorization, kind }: Trying): Promise<(string | undefined)[]> => {
  const requests = readsAndWrites(url)[kind] ?? [];
  const responses = requests.map(([path, body]) => post(app, { path, body: { ...body, requestId: "request" }, headers: { authorization } }));
  return Promise.all(responses.map(async (response) => errorOf(await answerOf(await response))));
};

const GRANTED: undefined[] = [undefined, undefined, undefined];

const REFUSED = ["Forbidden", "Forbidden", "Forbidden"];

test.each([
  ["private", ["Forbidden", ...REFUSED], REFUSED],
  ["link-read", [undefined, ...GRANTED], REFUSED],
  ["link-write", [undefined, ...GRANTED], GRANTED],
])("[ACCESS-4] [ACCESS-5] a signed-in holder of the link of a %s page reads and writes its state, files and comments as its access says", async (access, ...[reads, writes]) => {
  const { alice, bob } = await both();
  const url = await published(alice, { access });
  const authorization = await signIn(bob);

  await expect(tried(bob, { url, authorization, kind: "read" })).resolves.toStrictEqual(reads);
  await expect(tried(bob, { url, authorization, kind: "write" })).resolves.toStrictEqual(writes);
});

test.each([
  ["private", "Forbidden", "Forbidden"],
  ["link-read", undefined, "Forbidden"],
  ["link-write", undefined, undefined],
])("[ACCESS-7] an anonymous browser has the access of any other to a %s page", async (access, ...[read, write]) => {
  const { alice, bob } = await both();
  const url = await published(alice, { access });
  const errors = ["", await signIn(bob)].map(async (authorization) => {
    const reading = await opening(bob.app, { url, authorization });
    const writing = await post(bob.app, { path: "/view", body: { method: COMMIT, params: committing(21, [put("a")]), url, requestId: "request" }, headers: { authorization } });
    return [errorOf(reading), errorOf(await answerOf(writing))];
  });

  await expect(Promise.all(errors)).resolves.toStrictEqual([
    [read, write],
    [read, write],
  ]);
});

test("[ACCESS-8] the link of a shared page that the shell opens is the one it has in its address", async () => {
  const { alice, bob } = await both();
  const url = await published(alice, { access: "link-read" });

  await expect(opened(bob.app, { url })).resolves.toMatchObject({ page: { url, title: "Page", access: "link-read" } });
  await expect(opening(bob.app, { url: `${url}x` })).resolves.toMatchObject({ kind: "failure", failure: { error: "Forbidden", requestId: "request" } });
});

test("[COMMENTS-11] a comment in a browser is its signed-in viewer's, and an anonymous one is refused", async () => {
  const { alice, bob } = await both();
  const url = await published(alice, { access: "link-write" });
  const comment = { path: "/host", body: { operation: "comments_start", input: { opId: op(22), url, body: "Hello" }, requestId: "request" } };
  const [signed, unsigned] = [
    await answerOf(await post(bob.app, { ...comment, headers: { authorization: await signIn(bob) } })),
    await answerOf(await post(bob.app, comment)),
  ];

  expect(signed).toMatchObject({ kind: "result", result: { entries: [{ author: { name: "Bob" }, body: "Hello" }] } });
  expect(errorOf(unsigned)).toBe("Unauthenticated");
});

test("a method whose params the shell leaves out reaches the Store, which says what is wrong", async () => {
  const server = await started();
  const url = await published(server);
  const headers = { authorization: await signIn(server) };
  const answers = [
    await answerOf(await post(server.app, { path: "/view", body: { method: "agentpages/state/get", url, requestId: "request" }, headers })),
    await answerOf(await post(server.app, { path: "/host", body: { operation: "comments_list", requestId: "request" }, headers })),
  ];

  expect(answers.map(errorOf)).toStrictEqual(["InvalidParams", "InvalidParams"]);
});
