import type { HttpRecord } from "@agentpages/cli";
import { expect, test } from "vitest";
import { ALICE, ASSETS, get, KEY, opened, ORIGIN, post, type Post, published, signIn, started, wrongHost } from "./support/app.ts";
import { PAGE, START } from "./support/store.ts";

const MAIN_HEADERS = {
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src http://*.localhost:4747; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};

test.each([
  ["http://localhost:4748"],
  ["http://localhost"],
  ["https://localhost:4747"],
  ["http://127.0.0.1:4747"],
  ["http://localhost.:4747"],
  ["http://evil.test:4747"],
  ["http://page.localhost:4747"],
  [`http://${PAGE}.localhost:4748`],
  [`https://${PAGE}.localhost:4747`],
  [`http://${PAGE}.evil.test:4747`],
  [`http://a.${PAGE}.localhost:4747`],
  [`http://${PAGE}.a.localhost:4747`],
  ["http://localhost:4748/signin"],
  ["about:blank"],
])("[SEC-7] a request to %s, which is not an origin of the deployment, is refused", async (to) => {
  const { app, logs } = await started();
  const response = await get(app, [to]);

  expect(response.status).toBe(403);
  expect(Object.fromEntries(response.headers)).toStrictEqual({ "content-type": "text/plain;charset=UTF-8", "x-content-type-options": "nosniff", "cache-control": "no-store" });
  await expect(response.text()).resolves.toBe(wrongHost(ORIGIN, new URL(to).origin));
  expect(logs).toMatchObject([{ route: "elsewhere", status: 403 }]);
});

const URL_OF_PAGE = `${ORIGIN}/p/${PAGE}/secret`;

const POSTS: [string, unknown][] = [
  ["/signin", { token: ALICE.token }],
  ["/open", { url: URL_OF_PAGE, requestId: "request" }],
  ["/host", { operation: "pages_heads", input: { url: URL_OF_PAGE }, requestId: "request" }],
  ["/view", { method: "agentpages/identity/get", params: {}, url: URL_OF_PAGE, requestId: "request" }],
];

const REFUSALS: [string, Partial<Post>, number][] = [
  ["without an origin", { headers: { origin: "" } }, 403],
  ["from another port", { headers: { origin: "http://localhost:4748" } }, 403],
  ["from a page", { headers: { origin: `http://${PAGE}.localhost:4747` } }, 403],
  ["from a sandbox", { headers: { origin: "null" } }, 403],
  ["of a form", { headers: { "content-type": "application/x-www-form-urlencoded" } }, 415],
  ["of plain text", { headers: { "content-type": "text/plain" } }, 415],
  ["of no type", { headers: { "content-type": "" } }, 415],
  ["that is not JSON", { body: "{" }, 400],
  ["with another shape", { body: {} }, 400],
  ["of an array", { body: [] }, 400],
];

/** What the log calls each route. */
const ROUTES = new Map([["/signin", "other"], ["/open", "open"], ["/host", "host"], ["/view", "view"], ["/mcp", "mcp"]]);

const CASES = POSTS.flatMap(([path, body]) => REFUSALS.map(([what, changed, status]) => ({ path, what, status, request: { path, body, ...changed } })));

test.each(CASES)("[SEC-7] a POST to $path $what answers $status and reaches no Store", async ({ request, status }) => {
  const server = await started();
  const authorization = await signIn(server);
  const before = server.logs.length;
  const response = await post(server.app, { ...request, headers: { authorization, ...request.headers } });

  expect(response.status).toBe(status);
  expect(response.headers.get("set-cookie")).toBeNull();
  await expect(response.text()).resolves.toBe("");
  expect(server.logs.slice(before)).toMatchObject([{ source: "http", route: ROUTES.get(request.path), status }]);
});

test("[CMD-9] a POST of JSON with a charset is one of JSON", async () => {
  const { app } = await started();
  const response = await post(app, { path: "/signin", body: { token: ALICE.token }, headers: { "content-type": "application/json; charset=utf-8" } });

  expect(response.status).toBe(200);
});

test("[CMD-9] the shell knows its capability and nothing else", async () => {
  const { app, logs } = await started();
  const response = await get(app, [URL_OF_PAGE]);
  const html = await response.text();

  expect(response.status).toBe(200);
  expect(Object.fromEntries(response.headers)).toStrictEqual({ ...MAIN_HEADERS, "content-type": "text/html; charset=utf-8" });
  expect(html).toMatch(
    /^<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>agentpages<\/title><link rel="stylesheet" href="\/assets\/shell\.css"><script type="application\/json" id="deployment">\{"capability":\{"version":"0\.1","limits":[^<]*\}\}<\/script><script type="module" src="\/assets\/shell\.js"><\/script><\/head><body><\/body><\/html>$/u,
  );
  expect(html).not.toContain(PAGE);
  expect(logs).toMatchObject([{ route: "page" }]);
});

test.each([
  ["shell.js", "text/javascript; charset=utf-8", ASSETS.shellJs],
  ["shell.css", "text/css; charset=utf-8", ASSETS.shellCss],
  ["signin.js", "text/javascript; charset=utf-8", ASSETS.signinJs],
  ["render.js", "text/javascript; charset=utf-8", ASSETS.renderJs],
])("[CMD-9] the main origin serves %s", async (name, ...[type, text]) => {
  const { app, logs } = await started();
  const response = await get(app, [`${ORIGIN}/assets/${name}`]);

  expect(Object.fromEntries(response.headers)).toStrictEqual({ ...MAIN_HEADERS, "content-type": type });
  await expect(response.text()).resolves.toBe(text);
  expect(logs).toMatchObject([{ route: "asset" }]);
});

test.each([
  ["GET", "/mcp", "POST"],
  ["DELETE", "/mcp", "POST"],
  ["GET", "/open", "POST"],
  ["GET", "/host", "POST"],
  ["GET", "/view", "POST"],
  ["OPTIONS", "/view", "POST"],
  ["POST", "/p/a/b", "GET"],
  ["POST", "/assets/shell.js", "GET"],
  ["POST", "/render/pass", "GET"],
])("[CMD-9] %s %s answers 405", async (method, ...[path, allow]) => {
  const { app } = await started();
  const response = await app.fetch(new Request(`${ORIGIN}${path}`, { method }));

  expect(response.status).toBe(405);
  expect(Object.fromEntries(response.headers)).toStrictEqual({ ...MAIN_HEADERS, allow });
});

const PATHS = ["/", "/p", "/p/a", "/p/a/", "/p//b", "/p/a/b/c", "/x/p/a/b", "/mcp/", "/x/mcp", "/mcpx", "/openx", "/x/open", "/hostx", "/x/host", "/viewx", "/x/view", "/signin/", "/render", "/render/", "/render/a/b", "/x/render/a"];

const ASSET_PATHS = ["/assets/", "/assets/other.js", ...["shell.js", "shell.css", "signin.js", "render.js"].flatMap((name) => [`/x/assets/${name}`, `/assets/${name}x`])];

test.each([...PATHS, ...ASSET_PATHS])("[CMD-9] the main origin has nothing at %s", async (path) => {
  const { app } = await started();
  const responses = [await get(app, [`${ORIGIN}${path}`]), await app.fetch(new Request(`${ORIGIN}${path}`, { method: "PUT" }))];

  expect(responses.map(({ status }) => status)).toStrictEqual([404, 404]);
  expect(responses.map(({ headers }) => Object.fromEntries(headers))).toStrictEqual([MAIN_HEADERS, MAIN_HEADERS]);
});

test("[CMD-9] the main origin has nothing at /signin for another method", async () => {
  const { app } = await started();
  const response = await app.fetch(new Request(`${ORIGIN}/signin`, { method: "PUT" }));

  expect(response.status).toBe(404);
});

const sent = (error: unknown): Request => {
  const body = new ReadableStream({
    start: (controller) => {
      controller.error(error);
    },
  });
  const init = { method: "POST", body, duplex: "half", headers: { origin: ORIGIN, "content-type": "application/json" } };
  return new Request(`${ORIGIN}/view`, init);
};

test.each([
  [new RangeError("secret detail"), "RangeError"],
  ["secret detail", "string"],
])("[REL-27] [REL-28] a request that throws answers 500 with no detail, and is logged with its cause", async (thrown, cause) => {
  const { app, logs } = await started();
  const response = await app.fetch(sent(thrown));

  expect(response.status).toBe(500);
  expect(Object.fromEntries(response.headers)).toStrictEqual(MAIN_HEADERS);
  await expect(response.text()).resolves.toBe("");
  expect(logs).toStrictEqual([{ at: new Date(START).toISOString(), source: "http", route: "view", status: 500, durationMs: 0, cause }]);
});

const isHttp = (record: unknown): record is HttpRecord => JSON.stringify(record).includes('"source":"http"');

test("[REL-24] [REL-28] each HTTP request is one log record with no secret: of its route, or that of the Store when it was passed on", async () => {
  const server = await started();
  const url = await published(server, { access: "link-read" });
  const before = server.logs.length;
  const authorization = await signIn(server);
  const { src } = await opened(server.app, { url, authorization });
  await get(server.app, [src]);
  await get(server.app, [url]);
  await post(server.app, { path: "/host", body: { operation: "pages_heads", input: { url }, requestId: "request" } });
  await post(server.app, { path: "/view", body: { method: "agentpages/identity/get", params: {}, url, requestId: "request" } });
  const text = JSON.stringify(server.logs);
  const secrets = [ALICE.token, KEY, authorization.split(" ")[1], url.split("/").at(-1), src.split("#").at(-1)];

  expect(new Set(server.logs.slice(0, before).filter(isHttp).map(({ route }) => route))).toStrictEqual(new Set(["mcp"]));
  expect(server.logs.slice(before).filter(isHttp).map(({ route }) => route)).toStrictEqual(["other", "frame", "page"]);
  expect(server.logs.at(-1)).toMatchObject({ method: "agentpages/identity/get" });
  expect(secrets.filter((secret) => text.includes(String(secret)))).toStrictEqual([]);
});

test("[CMD-5] a record says when its request came and how long it took", async () => {
  const times = [START + 5, START + 12].values();
  const server = await started({ clock: { now: () => Number(times.next().value) } });
  await get(server.app, [ORIGIN]);

  expect(server.logs).toMatchObject([{ at: new Date(START + 5).toISOString(), durationMs: 7 }]);
});

test("[REL-32] a record that cannot be written does not change the answer", async () => {
  const { app } = await started({
    logger: {
      log: () => {
        throw new Error("The disk is full.");
      },
    },
  });
  const response = await get(app, [`${ORIGIN}/signin`]);

  expect(response.status).toBe(200);
});
