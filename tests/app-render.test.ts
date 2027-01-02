import { type App, CAPABILITY } from "@agentpages/cli";
import { createDecipheriv, createHmac } from "node:crypto";
import { expect, test } from "vitest";
import { agentOf, answerOf, called, get, KEY, opened, ORIGIN, POLICY, post, published, signIn, started } from "./support/app.ts";
import { isObject } from "./support/json.ts";
import { PICTURE, TAKEN } from "./support/renderer.ts";
import { fakeProcess, type FakeProcess } from "./support/render-process.ts";
import { until } from "./support/sockets.ts";
import { HTML, op, PAGE, START, uuid } from "./support/store.ts";

interface Frame {
  url: string;
  version: number;
  src: string;
  pass: string;
  capability: unknown;
}

/** A server with a browser and a private page, of which an agent asked for a picture. */
const rendering = async (content: Record<string, unknown> = {}) => {
  const children: FakeProcess[] = [];
  const server = await started({
    startBrowser: () => {
      const child = fakeProcess();
      children.push(child);
      return child;
    },
  });
  const url = await published(server, { content });
  const agent = await agentOf(server);
  const asking = agent.callTool({ name: "pages_render", arguments: { pageId: PAGE, viewport: { width: 400, height: 300 }, y: 7 } });
  await until(() => children.length === 1);
  const [child = fakeProcess()] = children;
  child.say({ kind: "ready" });
  const task = child.got.find(isObject);
  return { server, url, child, children, asking, task: { ...task }, address: String(task?.address) };
};

const finish = (child: FakeProcess): void => {
  child.say({ kind: "opened" });
  child.say(TAKEN);
  child.end();
};

const isFrame = (value: unknown): value is Frame => isObject(value) && typeof value.src === "string";

/** What the document at the address of a render holds. */
const framed = async (app: App, address: string): Promise<Frame> => {
  const held: unknown = JSON.parse(String(/id="deployment">(?<held>[^<]*)</u.exec(await (await get(app, [address])).text())?.groups?.held));
  if (!isFrame(held)) throw new Error("The document frames no page.");
  return held;
};

test("[RENDER-1] [RENDER-4] an agent asks for a picture of its page and gets it", async () => {
  const { child, asking, task } = await rendering();
  finish(child);
  const { structuredContent, content } = await asking;

  expect(task).toStrictEqual({ address: expect.stringMatching(/^http:\/\/localhost:4747\/render\/[\w.-]+$/u) as unknown, settleTimeoutMs: 10_000, viewport: { width: 400, height: 300 }, theme: "light", y: 7 });
  expect(structuredContent).toMatchObject({ version: 1, seq: 0, settled: true, image: { mimeType: "image/png", width: 400, height: 300 } });
  expect(content).toMatchObject([{ type: "text" }, { type: "image", mimeType: "image/png", data: PICTURE.data }]);
});

test("[RENDER-3] the server advertises render exactly when it has a browser", async () => {
  const { server } = await rendering();
  const withBrowser = (await agentOf(server)).getServerCapabilities()?.extensions;
  const without = (await agentOf(await started())).getServerCapabilities()?.extensions;

  expect(Object.values({ ...withBrowser })).toMatchObject([{ render: { maxWidth: 1568, maxHeight: 1568, settleTimeoutMs: 10_000 } }]);
  expect(JSON.stringify(without)).not.toContain("render");
});

test("[RENDER-19] the browser gets a document of the main origin, which frames the page as a host frames it", async () => {
  const { server, url, address } = await rendering({ csp: { connectDomains: ["https://api.test"] } });
  const response = await get(server.app, [address]);
  const frame = await framed(server.app, address);
  const view = await get(server.app, [frame.src]);
  const shell = await get(server.app, [url]);

  expect(response.status).toBe(200);
  expect(Object.fromEntries(response.headers)).toStrictEqual(Object.fromEntries(shell.headers));
  await expect(response.text()).resolves.toMatch(/<title>agentpages<\/title>.*<script type="module" src="\/assets\/render\.js"><\/script><\/head><body><\/body>/u);
  expect(frame).toStrictEqual({ capability: expect.objectContaining({ version: "0.1" }) as unknown, url, version: 1, src: expect.any(String) as unknown, pass: address.split("/").at(-1) });
  expect(new URL(frame.src).origin).toBe(`http://${PAGE}.localhost:4747`);
  expect(view.headers.get("content-security-policy")).toBe(POLICY.replace("connect-src 'self'", "connect-src 'self' https://api.test"));
  await expect(view.text()).resolves.toBe(HTML);
});

test("[PRESENCE-5] a page that is drawn for its picture has no presence, which everyone else who opens it has", async () => {
  const { server, address } = await rendering();
  const { capability } = await framed(server.app, address);
  const advertised = (await agentOf(server)).getServerCapabilities()?.extensions;

  expect(Object.values({ ...advertised })).toMatchObject([{ presence: CAPABILITY.presence }]);
  expect(JSON.stringify(capability)).not.toContain("presence");
});

const STATE = { method: "agentpages/state/list", params: { scope: "page", collection: "tasks" }, requestId: "request" };

const COMMIT = { method: "agentpages/state/commit", params: { scope: "page", opId: op(70), ops: [] }, requestId: "request" };

test("[RENDER-20] the pass of a render reads its page through the bridge, and writes nothing", async () => {
  const { server, url, address } = await rendering();
  const { pass } = await framed(server.app, address);
  const headers = { authorization: `Render ${pass}` };
  const ask = async (body: object): Promise<unknown> => answerOf(await post(server.app, { path: "/view", body: { ...body, url }, headers }));

  expect(await ask(STATE)).toStrictEqual({ kind: "result", result: { documents: [], seq: 0 } });
  expect(await ask(COMMIT)).toMatchObject({ kind: "failure", failure: { error: "Forbidden" } });
  expect(await ask({ method: "agentpages/identity/get", params: {}, requestId: "request" })).toStrictEqual({ kind: "result", result: { viewer: null } });
  expect((await post(server.app, { path: "/view", body: { ...STATE, url }, headers: { ...headers, origin: `http://${PAGE}.localhost:4747` } })).status).toBe(403);
});

test("[RENDER-20] the pass of a render reads no other page of its owner", async () => {
  const { server, address } = await rendering();
  const other = await published(server, { pageId: uuid(2) });
  const { pass } = await framed(server.app, address);
  const answer = await answerOf(await post(server.app, { path: "/view", body: { ...STATE, url: other }, headers: { authorization: `Render ${pass}` } }));

  expect(answer).toMatchObject({ kind: "failure", failure: { error: "Forbidden" } });
});

test("[RENDER-20] [SEC-3] a page that the rendered one shows in a frame is read when its link is shared, and never written", async () => {
  const { server, address } = await rendering();
  const other = await published(server, { pageId: uuid(2), access: "link-write" });
  const { pass } = await framed(server.app, address);
  const ask = async (body: object): Promise<unknown> => answerOf(await post(server.app, { path: "/view", body: { ...body, url: other }, headers: { authorization: `Render ${pass}` } }));

  expect(await ask(STATE)).toMatchObject({ kind: "result" });
  expect(await ask(COMMIT)).toMatchObject({ kind: "failure", failure: { error: "Forbidden" } });
});

/** How a server answers whoever presents this as a pass: at the address of a render, and over the bridge. */
const presenting = async (app: App, [pass, url]: [string, string]): Promise<number[]> => [
  (await get(app, [`${ORIGIN}/render/${pass}`])).status,
  (await post(app, { path: "/view", body: { ...STATE, url }, headers: { authorization: `Render ${pass}` } })).status,
];

test("[SEC-3] the ticket in the address of a view is no pass, not even that of its owner", async () => {
  const { server, url } = await rendering();
  const { src } = await opened(server.app, { url, authorization: await signIn(server) });
  const ticket = String(src.split("#").at(-1));

  expect(await presenting(server.app, [`${PAGE}.${ticket}`, url])).toStrictEqual([404, 401]);
  expect(await presenting(server.app, [ticket, url])).toStrictEqual([404, 401]);
});

test("[SEC-3] a pass is no ticket, no session and no token", async () => {
  const { server, url, address } = await rendering();
  const { pass } = await framed(server.app, address);
  const body = { ...STATE, url };
  const statuses = [`Session ${pass}`, `Bearer ${pass}`, `render ${pass}`, `x Render ${pass}`, pass].map(async (authorization) => (await post(server.app, { path: "/view", body, headers: { authorization } })).status);

  expect((await get(server.app, [`http://${PAGE}.localhost:4747/frame/${String(pass.split(".")[1])}`])).status).toBe(404);
  expect(await Promise.all(statuses)).toStrictEqual([401, 401, 401, 401, 401]);
  expect((await post(server.app, { path: "/mcp", body: {}, headers: { authorization: `Bearer ${pass}` } })).status).toBe(401);
});

/** What a pass holds, as anyone with the key of the server can read it. */
const unsealed = (pass: string): unknown => {
  const bytes = Buffer.from(pass.slice(37), "base64url");
  const key = createHmac("sha256", KEY).update("pass").digest();
  const opener = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12)).setAAD(Buffer.from(PAGE)).setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([opener.update(bytes.subarray(28)), opener.final()]).toString());
};

test("[SEC-3] a pass names the page, its link and its version, and no person", async () => {
  const { url, address } = await rendering();

  expect(unsealed(String(address.split("/").at(-1)))).toStrictEqual({ url, version: 1, exp: START + 60_000 });
});

test("[CMD-14] a pass of another page, or one that was changed, is none", async () => {
  const { server, url, address } = await rendering();
  const { pass } = await framed(server.app, address);
  const passes = [pass.replace(PAGE, uuid(2)), pass.slice(0, -4), PAGE, ".", "x"];

  expect(await Promise.all(passes.map((changed) => presenting(server.app, [changed, url])))).toStrictEqual(passes.map(() => [404, 401]));
});

test("[CMD-14] a pass lasts a minute", async () => {
  const { server, url, address } = await rendering();
  const { pass } = await framed(server.app, address);
  server.clock.time += 60_000;
  const last = await presenting(server.app, [pass, url]);
  server.clock.time += 1;

  expect([last, await presenting(server.app, [pass, url])]).toStrictEqual([[200, 200], [404, 401]]);
});

test("[CMD-14] a page that changed or went away since the render began is not framed", async () => {
  const { server, address } = await rendering();
  await published(server, { baseVersion: 1 });
  const changed = await get(server.app, [address]);
  await called(server, ["pages_delete", { opId: op(71), pageId: PAGE }]);
  const gone = await get(server.app, [address]);

  expect([changed.status, gone.status]).toStrictEqual([409, 409]);
});

test("[REL-28] the log of a render holds neither its pass nor the link of the page", async () => {
  const { server, url, child, asking, address } = await rendering();
  const { pass } = await framed(server.app, address);
  finish(child);
  await asking;
  const text = JSON.stringify(server.logs);

  expect(text).toContain('"route":"render","status":200');
  expect([pass, pass.split(".")[1], url.split("/").at(-1)].filter((secret) => text.includes(String(secret)))).toStrictEqual([]);
});

test("[RENDERER-2] a server that closes ends the render that runs, and takes no other picture", async () => {
  const { server, child, children, asking } = await rendering();
  await server.app.close();

  expect(child.got.at(-1)).toBe("SIGTERM");
  expect((await asking).structuredContent).toMatchObject({ error: "Unavailable" });
  expect(await called(server, ["pages_render", { pageId: PAGE }])).toMatchObject({ error: "Unavailable" });
  expect(children).toHaveLength(1);
  await expect((await started()).app.close()).resolves.toBeUndefined();
});
