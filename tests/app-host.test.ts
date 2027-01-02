import { type Authenticator, CAPABILITY, readAssets, tokenAuthenticator } from "@agentpages/cli";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { agentOf, ALICE, ASSETS, BOB, called, get, opened, ORIGIN, post, published, started, wrongHost } from "./support/app.ts";
import { newFolder, newPlace, tokenOf } from "./support/cli.ts";
import { ask } from "./support/sockets.ts";

const HOSTED = "https://pages.example";

/** Many people, each known by a header that a login in front of the server sets. */
const byHeader: Authenticator = {
  agent: (request) => tokenAuthenticator(BOB).agent(request),
  visitor: ({ headers }) => {
    const name = headers.get("x-user");
    return Promise.resolve(name === null ? { kind: "anonymous" } : { kind: "viewer", subject: name, name });
  },
  respond: ({ url }) => Promise.resolve(new URL(url).pathname === "/login" ? new Response("Welcome") : undefined),
};

test("[CMD-16] a server knows the people that the login of its host knows, and no others", async () => {
  const alice = await started();
  const url = await published(alice, { access: "link-read" });
  const { app } = await started({ storage: alice.options.storage, authenticator: byHeader });
  const asking = { path: "/view", body: { method: "agentpages/identity/get", params: {}, url, requestId: "request" } };
  const named = await post(app, { ...asking, headers: { "x-user": "Carol" } });
  const agent = await post(app, { path: "/mcp", body: {}, headers: { authorization: `Bearer ${ALICE.token}` } });

  await expect(named.json()).resolves.toMatchObject({ result: { viewer: { name: "Carol" } } });
  await expect((await get(app, [`${ORIGIN}/login`])).text()).resolves.toBe("Welcome");
  expect([agent.status, (await get(app, [`${ORIGIN}/signin`])).status]).toStrictEqual([401, 404]);
});

test("[CMD-16] a server has the limits that its host chose, for an agent and for a browser", async () => {
  const limits = { ...CAPABILITY.limits, maxHtmlBytes: 10, maxRequestBytes: 14_000_000 };
  const server = await started({ capability: { ...CAPABILITY, limits } });
  const extensions = (await agentOf(server)).getServerCapabilities()?.extensions;
  const url = `${ORIGIN}/p/x/y`;
  const large = await post(server.app, { path: "/open", body: " ".repeat(limits.maxRequestBytes + 1) });

  expect(Object.values({ ...extensions })).toMatchObject([{ limits }]);
  await expect((await get(server.app, [url])).text()).resolves.toContain('"maxHtmlBytes":10');
  expect(large.status).toBe(413);
});

test("[CMD-16] a server asks the limiter of its host", async () => {
  const server = await started({ limiter: { check: () => Promise.resolve({ retryAfterMs: 5 }) } });

  await expect(called(server, ["types_list", {}])).resolves.toMatchObject({ error: "RateLimited" });
});

test("[CMD-16] a host serves the browser code of a folder, with its own CSS after it", async () => {
  const { assets, types } = readAssets(pathToFileURL(`${newFolder()}/`));
  const { app } = await started({ assets: { ...assets, shellCss: `${assets.shellCss}:root { --brand: red }` }, types });

  await expect((await get(app, [`${ORIGIN}/assets/shell.js`])).text()).resolves.toBe(ASSETS.shellJs);
  await expect((await get(app, [`${ORIGIN}/assets/shell.css`])).text()).resolves.toBe(`${ASSETS.shellCss}:root { --brand: red }`);
});

test("[CMD-15] a server with TLS serves the shell and each page under its origin", async () => {
  const server = await started({ origin: HOSTED });
  const url = await published(server, { access: "link-read" });
  const { src } = await opened(server.app, { url, to: HOSTED });

  expect([url.startsWith(`${HOSTED}/p/`), new URL(src).protocol, new URL(src).host.endsWith(".pages.example")]).toStrictEqual([true, "https:", true]);
  expect([(await get(server.app, [url])).status, (await get(server.app, [src])).status]).toStrictEqual([200, 200]);
});

test("[CMD-15] a command behind a proxy with TLS says its origin, and serves what the proxy passes on", async () => {
  const { start } = await newPlace();
  const command = await start(undefined, ["--origin", HOSTED]);
  const { port } = command;
  const body = JSON.stringify({ token: tokenOf(command) });
  const passed = { port, path: "/signin", headers: { host: "pages.example", origin: HOSTED, "content-type": "application/json" } };

  expect(command.said()).toContain(`agentpages 0.1 on ${HOSTED}\n`);
  expect(command.browsers).toStrictEqual([HOSTED]);
  expect((await ask({ ...passed, method: "POST", body })).status).toBe(200);
  await expect(ask({ ...passed, method: "POST", body, headers: { ...passed.headers, origin: "http://pages.example" } })).resolves.toStrictEqual({ status: 403, text: "" });
});

test.each([
  ["that changes the host", ["--origin", HOSTED], (port: number) => ({ origin: HOSTED, host: `localhost:${port}` })],
  ["for another site", ["--origin", HOSTED], () => ({ origin: HOSTED, host: "other.example" })],
  ["it was not told of", [], (port: number) => ({ origin: `http://localhost:${port}`, host: "pages.example" })],
] satisfies [string, string[], (port: number) => { origin: string; host: string }][])("[CMD-15] a proxy %s gets a refusal that says what to change", async (_, ...[args, at]) => {
  const { start } = await newPlace();
  const { port } = await start(undefined, args);
  const { origin, host } = at(port);
  const requested = `${new URL(origin).protocol}//${host}`;

  await expect(ask({ port, path: "/signin", headers: { host } })).resolves.toStrictEqual({ status: 403, text: wrongHost(origin, requested) });
});
