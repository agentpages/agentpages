import { createHmac } from "node:crypto";
import { open, tokenAuthenticator } from "agentpages";
import { expect, test } from "vitest";
import { ALICE, answerOf, BOB, get, opened, opening, ORIGIN, post, published, type Server, signIn, started } from "./support/app.ts";
import { COMMIT, committing, errorOf, op, PAGE, put, viewerId } from "./support/store.ts";

/** The server of alice, and one of bob over the same Store. */
const both = async (): Promise<{ alice: Server; bob: Server }> => {
  const alice = await started();
  return { alice, bob: await started({ storage: alice.options.storage, secrets: BOB }) };
};

const SESSION = /^agentpages=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=31536000$/u;

test("[SEC-3] signing in answers a cookie that only the main origin gets and no script reads, and that is not the token", async () => {
  const { app } = await started();
  const response = await post(app, { path: "/signin", body: { token: ALICE.token } });
  const cookie = String(response.headers.get("set-cookie"));

  expect(response.status).toBe(204);
  expect(cookie).toMatch(SESSION);
  expect(cookie).not.toContain(ALICE.token);
  expect(cookie).not.toContain(ALICE.key);
});

const derived = (purpose: string): string => createHmac("sha256", ALICE.key).update(purpose).digest("base64url");

test("a session and the id of a viewer stay what they were when the server starts again", async () => {
  const server = await started();
  const cookie = await signIn(server);
  const url = await published(server);
  const identity = await post(server.app, { path: "/view", body: { method: "agentpages/identity/get", params: {}, url, requestId: "request" }, headers: { cookie } });

  expect(cookie).toBe(`agentpages=${derived("session")}`);
  await expect(answerOf(identity)).resolves.toStrictEqual({ kind: "result", result: { viewer: { id: viewerId({ subject: "user:alice", pageId: PAGE, key: derived("actor") }), name: "Alice" } } });
});

test("[SEC-3] the cookie of an https deployment is bound to its host", async () => {
  const origin = "https://pages.test";
  const server = await started({ origin });
  const response = await post(server.app, { path: "/signin", body: { token: ALICE.token }, to: origin, headers: { origin } });
  const page = await get(server.app, [`${origin}/p/a/b`, await signIn(server)]);

  expect(response.headers.get("set-cookie")).toMatch(/^__Host-agentpages=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=31536000; Secure$/u);
  await expect(page.text()).resolves.toContain('data-visitor="viewer"');
});

test.each([["wrong"], [""], [`${ALICE.token}x`], [ALICE.token.slice(0, -1)]])("the token '%s' signs nobody in", async (token) => {
  const { app } = await started();
  const response = await post(app, { path: "/signin", body: { token } });

  expect(response.status).toBe(401);
  expect(response.headers.get("set-cookie")).toBeNull();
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

const forged = (cookie: string): string[] => [
  "",
  cookie.slice(0, -1),
  `${cookie}x`,
  `x${cookie}`,
  cookie.replace("agentpages=", "__Host-agentpages="),
  `agentpages=${ALICE.token}`,
  "agentpages=",
  `other=${cookie.replace("=", "")}`,
];

test("only the cookie the server gave is a viewer", async () => {
  const server = await started();
  const cookie = await signIn(server);
  const visitors = [cookie, `agentpages=tossed; ${cookie}`, `a=b; ${cookie}; c=d`, ...forged(cookie)].map(async (sent) => {
    const page = await get(server.app, [`${ORIGIN}/p/a/b`, sent]);
    return /data-visitor="(?<kind>\w+)"/u.exec(await page.text())?.groups?.kind;
  });

  await expect(Promise.all(visitors)).resolves.toStrictEqual(["viewer", "viewer", "viewer", ...forged(cookie).map(() => "anonymous")]);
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
  const request = new Request(`${ORIGIN}/`, { headers: { authorization: `Bearer ${ALICE.token}`, cookie: await signIn(server) } });

  await expect(authenticator.agent(request)).resolves.toStrictEqual({ kind: "agent", subject: "alice" });
  await expect(authenticator.visitor(request)).resolves.toStrictEqual({ kind: "viewer", subject: "alice", name: "Alice" });
  await expect(authenticator.respond(request)).resolves.toBeUndefined();
});

test("[ACCESS-3] the owner reads and writes a private page in a browser, under any link of it, and nobody else does", async () => {
  const { alice, bob } = await both();
  const url = await published(alice);
  const stale = `${ORIGIN}/p/${PAGE}/an-old-secret`;
  const viewers: [Server, string][] = [[alice, await signIn(alice)], [alice, ""], [bob, await signIn(bob)]];
  const errors = viewers.map(async ([{ app }, cookie]) => [errorOf(await opening(app, { url, cookie })), errorOf(await opening(app, { url: stale, cookie }))]);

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
  cookie: string;
  kind: "read" | "write";
}

const tried = ({ app }: Server, { url, cookie, kind }: Trying): Promise<(string | undefined)[]> => {
  const requests = readsAndWrites(url)[kind] ?? [];
  const responses = requests.map(([path, body]) => post(app, { path, body: { ...body, requestId: "request" }, headers: { cookie } }));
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
  const cookie = await signIn(bob);

  await expect(tried(bob, { url, cookie, kind: "read" })).resolves.toStrictEqual(reads);
  await expect(tried(bob, { url, cookie, kind: "write" })).resolves.toStrictEqual(writes);
});

test.each([
  ["private", "Forbidden", "Forbidden"],
  ["link-read", undefined, "Forbidden"],
  ["link-write", undefined, undefined],
])("[ACCESS-7] an anonymous browser has the access of any other to a %s page", async (access, ...[read, write]) => {
  const { alice, bob } = await both();
  const url = await published(alice, { access });
  const errors = ["", await signIn(bob)].map(async (cookie) => {
    const reading = await opening(bob.app, { url, cookie });
    const writing = await post(bob.app, { path: "/view", body: { method: COMMIT, params: committing(21, [put("a")]), url, requestId: "request" }, headers: { cookie } });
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
    await answerOf(await post(bob.app, { ...comment, headers: { cookie: await signIn(bob) } })),
    await answerOf(await post(bob.app, comment)),
  ];

  expect(signed).toMatchObject({ kind: "result", result: { entries: [{ author: { name: "Bob" }, body: "Hello" }] } });
  expect(errorOf(unsigned)).toBe("Unauthenticated");
});

test("a method whose params the shell leaves out reaches the Store, which says what is wrong", async () => {
  const server = await started();
  const url = await published(server);
  const headers = { cookie: await signIn(server) };
  const answers = [
    await answerOf(await post(server.app, { path: "/view", body: { method: "agentpages/state/get", url, requestId: "request" }, headers })),
    await answerOf(await post(server.app, { path: "/host", body: { operation: "comments_list", requestId: "request" }, headers })),
  ];

  expect(answers.map(errorOf)).toStrictEqual(["InvalidParams", "InvalidParams"]);
});
