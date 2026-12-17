import { createDecipheriv, createHmac } from "node:crypto";
import { expect, test } from "vitest";
import { ALICE, answerOf, BOB, called, DOWN, get, KEY, opened, opening, ORIGIN, POLICY, post, published, shown, signIn, started, viewAt } from "./support/app.ts";
import { declaring, HTML, op, PAGE, START, uuid } from "./support/store.ts";

const FRAME = `http://${PAGE}.localhost:4747`;

const HEADERS = {
  "content-security-policy": POLICY,
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "same-origin",
  "origin-agent-cluster": "?1",
};

const HTML_HEADERS = { ...HEADERS, "content-type": "text/html; charset=utf-8" };

test("[SEC-1] each page is served from an origin of its own, which is not the main origin", async () => {
  const { server, src } = await shown();
  const second = await published(server, { pageId: uuid(2), access: "link-read" });
  const other = await opened(server.app, { url: second });

  expect(new URL(src).origin).toBe(FRAME);
  expect(new URL(other.src).origin).toBe(`http://${uuid(2)}.localhost:4747`);
  expect((await get(server.app, [other.src])).status).toBe(200);
});

test("[SEC-1] the frame of a page answers its html with the policy of a page, and only the main origin may frame it", async () => {
  const { server, src } = await shown();
  const response = await get(server.app, [src]);

  expect(response.status).toBe(200);
  expect(Object.fromEntries(response.headers)).toStrictEqual(HTML_HEADERS);
  expect(response.headers.get("content-security-policy")).toContain("frame-ancestors http://localhost:4747");
  await expect(response.text()).resolves.toBe(HTML);
});

test.each([["document", 403], ["iframe", 200]])("[SEC-10] a view, and what opens it, that a browser asks for as a %s is answered %i", async (destination, status) => {
  const { server, src } = await shown();
  const responses = [src, viewAt(src)].map((url) => server.app.fetch(new Request(url, { headers: { "sec-fetch-dest": destination } })));

  expect((await Promise.all(responses)).map((response) => response.status)).toStrictEqual([status, status]);
});

test("[HOST-27] a frame starts with a document that holds nothing of the page, which a page may frame too", async () => {
  const { server, src } = await shown();
  const response = await server.app.fetch(new Request(src));
  const text = await response.text();

  expect(Object.fromEntries(response.headers)).toStrictEqual({ ...HTML_HEADERS, "content-security-policy": `${HEADERS["content-security-policy"]} http://*.localhost:4747` });
  expect(text).toContain("<html data-opening>");
  expect(text).not.toContain(HTML);
  expect(server.logs.at(-1)).toMatchObject({ route: "opening" });
});

test("[SEC-1] a ticket opens the page it is for, and is nothing at the origin of another page or the main one", async () => {
  const { server, src } = await shown();
  await published(server, { pageId: uuid(2), access: "link-read" });
  const statuses = [src.replace(PAGE, uuid(2)), src.replace(FRAME, ORIGIN)].map(async (url) => (await get(server.app, [url])).status);

  await expect(Promise.all(statuses)).resolves.toStrictEqual([404, 404]);
});

const tampered = (src: string): string[] => {
  const start = `${FRAME}/frame/`;
  const bytes = Buffer.from(src.slice(start.length), "base64url");
  const flipped = [0, 12, 28, bytes.length - 1].map((at) => bytes.map((byte, index) => (index === at ? byte ^ 1 : byte)));
  const shortened = [bytes.subarray(0, 28), bytes.subarray(0, 20), bytes.subarray(0, 4), bytes.subarray(0, -1)];
  return [...flipped, ...shortened].map((changed) => `${start}${Buffer.from(changed).toString("base64url")}`);
};

test("[CMD-10] a ticket that was changed opens nothing", async () => {
  const { server, src } = await shown();
  const statuses = tampered(src).map(async (url) => (await get(server.app, [url])).status);

  await expect(Promise.all(statuses)).resolves.toStrictEqual(tampered(src).map(() => 404));
});

test("[CMD-10] a ticket of a server with another key opens nothing", async () => {
  const { server, src } = await shown();
  const other = await started({ storage: server.options.storage, key: KEY.toUpperCase() });

  expect((await get(other.app, [src])).status).toBe(404);
});

test("[CMD-10] a ticket lasts a minute, and the same page never gets the same one twice", async () => {
  const { server, src, url } = await shown();
  server.clock.time += 60_000;
  const last = await get(server.app, [src]);
  server.clock.time += 1;
  const late = await get(server.app, [src]);

  expect([last.status, late.status]).toStrictEqual([200, 410]);
  expect((await opened(server.app, { url })).src).not.toBe((await opened(server.app, { url })).src);
});

test("[PAGES-19] a ticket for a version that is no longer current opens nothing, and the next one opens the new version", async () => {
  const { server, src, url } = await shown();
  await published(server, { baseVersion: 1, content: { html: "<p>2" } });
  const stale = await get(server.app, [src]);
  const current = await get(server.app, [(await opened(server.app, { url })).src]);

  expect(stale.status).toBe(409);
  await expect(current.text()).resolves.toBe("<p>2");
});

test("[CMD-10] a ticket opens nothing once its viewer may no longer read the page", async () => {
  const { server, src } = await shown();
  await called(server, ["pages_set_access", { opId: op(50), pageId: PAGE, access: "private" }]);
  const closed = await get(server.app, [src]);
  await called(server, ["pages_delete", { opId: op(51), pageId: PAGE }]);
  const gone = await get(server.app, [src]);

  expect([closed.status, gone.status]).toStrictEqual([403, 404]);
  expect(Object.fromEntries(closed.headers)).toStrictEqual(HEADERS);
  await expect(closed.text()).resolves.toBe("");
});

test("[CMD-10] a frame whose Store does not answer is unavailable", async () => {
  const { src } = await shown();
  const broken = await started({ storage: DOWN });

  expect((await get(broken.app, [src])).status).toBe(503);
});

test("[SEC-3] the authority of a frame is its ticket's, whatever proof it is sent with", async () => {
  const { server, src, url } = await shown();
  await called(server, ["pages_set_access", { opId: op(50), pageId: PAGE, access: "private" }]);
  const authorization = await signIn(server);
  const anonymous = await get(server.app, [src, authorization]);
  const owner = await get(server.app, [(await opened(server.app, { url, authorization })).src]);

  expect([anonymous.status, owner.status]).toStrictEqual([403, 200]);
});

test("[SEC-3] a ticket is a bearer address, which opens the page as the viewer it was made for", async () => {
  const alice = await started();
  const url = await published(alice);
  const bob = await started({ storage: alice.options.storage, user: BOB });
  const { src } = await opened(alice.app, { url, authorization: await signIn(alice) });

  expect((await get(bob.app, [src])).status).toBe(200);
  await expect(opening(bob.app, { url, authorization: await signIn(bob) })).resolves.toMatchObject({ failure: { error: "Forbidden" } });
});

test.each(["/", "/frame/", "/frame/a/b", "/x/frame", "/x/frame/a", "/frame/a.b", "/open", "/host", "/view", "/mcp", "/signin", "/assets/shell.js", "/p/a/b"])(
  "[SEC-3] the origin of a page serves nothing but its view and what opens it: not %s",
  async (path) => {
    const server = await started();
    const authorization = await signIn(server);
    const responses = [
      await get(server.app, [`${FRAME}${path}`, authorization]),
      await post(server.app, { path, body: { token: ALICE.token }, to: FRAME, headers: { origin: FRAME, authorization } }),
    ];

    expect(responses.map(({ status }) => status)).toStrictEqual([404, 404]);
    expect(responses.map(({ headers }) => Object.fromEntries(headers))).toStrictEqual([HEADERS, HEADERS]);
    expect(server.logs.slice(-2)).toMatchObject([{ route: "frame" }, { route: "frame" }]);
  },
);

test("[SEC-3] a view is only read", async () => {
  const { server, src } = await shown();
  const response = await post(server.app, { path: new URL(src).pathname, body: {}, to: FRAME });

  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe("GET");
});

const textOf = async (response: Response): Promise<string> => JSON.stringify([...response.headers]) + (await response.text());

/** What a ticket says to whoever knows the key of the server: AES-256-GCM after its iv and its tag. */
const unsealed = (src: string): unknown => {
  const bytes = Buffer.from(src.slice(`${FRAME}/frame/`.length), "base64url");
  const cipher = createDecipheriv("aes-256-gcm", createHmac("sha256", KEY).update("ticket").digest(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(PAGE)).setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString());
};

test("[SEC-3] only the key of the server opens a ticket, which names its page and its viewer", async () => {
  const { server, src, url } = await shown();
  const owned = await opened(server.app, { url, authorization: await signIn(server) });
  const ticket = { url, version: 1, exp: START + 60_000 };

  expect(unsealed(src)).toStrictEqual({ ...ticket, visitor: { kind: "anonymous" } });
  expect(unsealed(owned.src)).toStrictEqual({ ...ticket, visitor: { kind: "viewer", subject: "user:alice", name: "Alice" } });
});

test("[SEC-3] nothing a frame is given has the token, the session, the key, the subject or the secret of the link", async () => {
  const server = await started();
  const url = await published(server);
  const authorization = await signIn(server);
  const { src } = await opened(server.app, { url, authorization });
  const ticket = src.slice(`${FRAME}/frame/`.length);
  const told = [
    src,
    Buffer.from(ticket, "base64url").toString("latin1"),
    await textOf(await get(server.app, [src, authorization])),
    await textOf(await get(server.app, [`${src}x`, authorization])),
    await textOf(await post(server.app, { path: "/open", body: { url, requestId: "r" }, headers: { origin: FRAME, authorization } })),
  ].join("\n");
  const secrets = [ALICE.token, KEY, authorization.replace("Session ", ""), "alice", "Alice", String(url.split("/").at(-1))];

  expect(secrets.filter((secret) => told.includes(secret))).toStrictEqual([]);
  expect(told).toContain(HTML.replaceAll('"', String.raw`"`));
});

test("[HOST-3] [SEC-6] a typed page runs under the headers of any page, from the policy of its type", async () => {
  const server = await started();
  const content = { html: "<p>deck", csp: { connectDomains: ["https://api.test"] }, permissions: { camera: {} } };
  await called(server, ["types_publish", { ...declaring("deck", 8), content }]);
  const url = await published(server, { content: { kind: "type", typeId: "deck", typeVersion: 1 } });
  const view = await opened(server.app, { url, authorization: await signIn(server) });
  const response = await get(server.app, [view.src]);

  expect(view).toStrictEqual({
    page: expect.objectContaining({ pageId: PAGE }) as unknown,
    type: expect.objectContaining({ typeId: "deck", version: 1 }) as unknown,
    permissions: { camera: {} },
    src: expect.any(String) as unknown,
    visitor: "viewer",
    viewerAccess: "write",
  });
  expect(Object.fromEntries(response.headers)).toStrictEqual({
    ...HTML_HEADERS,
    "content-security-policy": POLICY.replace("connect-src 'self'", "connect-src 'self' https://api.test"),
  });
  await expect(response.text()).resolves.toBe("<p>deck");
});

test("[HOST-3] an html page has no type, and the shell gets neither its html nor its policy", async () => {
  const server = await started();
  const url = await published(server, { access: "link-read", content: { csp: { connectDomains: ["https://api.test"] } } });
  const response = await post(server.app, { path: "/open", body: { url, requestId: "request" } });
  const answer = await answerOf(response);

  expect(answer).toStrictEqual({ kind: "result", result: { page: expect.any(Object) as unknown, src: expect.any(String) as unknown, visitor: "anonymous", viewerAccess: "read" } });
});
