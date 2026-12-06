import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { readFileSync, statSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ASSETS } from "./support/app.ts";
import { clientOf, type Command, newPlace, stopped, tokenOf } from "./support/cli.ts";
import { isObject } from "./support/json.ts";
import { ask } from "./support/sockets.ts";
import { HTML, op, PAGE, resultOf } from "./support/store.ts";

test("a command that listens says where, and how to connect an agent and a browser", async () => {
  const { start } = await newPlace();
  const command = await start();
  const origin = `http://localhost:${command.port}`;
  const token = tokenOf(command);

  expect(token).toMatch(/^[\w-]{43}$/u);
  expect(command.said()).toBe(`agentpages 0.1 on ${origin}
Data: ${command.data}

Connect Claude Code:
  claude mcp add --transport http agentpages ${origin}/mcp --header "Authorization: Bearer ${token}"

Sign in your browser, once:
  ${origin}/signin#${token}
`);
});

test.each(["127.0.0.1", "::1"])("it listens on %s, and logs each request as a line of JSON", async (host) => {
  const { start } = await newPlace();
  const { port, logged } = await start();
  const { status } = await ask({ host, port, path: "/signin" });

  expect(status).toBe(200);
  expect(logged()).toMatchObject([{ source: "http", route: "other", status: 200 }]);
});

const modeOf = (path: string): number => statSync(path).mode % 0o1000;

test("[SEC-3] the secrets are made once, for this user alone", async () => {
  const { start } = await newPlace();
  const first = await start();
  const path = join(first.data, "secrets.json");
  const text = readFileSync(path, "utf8");
  const secrets: unknown = JSON.parse(text);
  await stopped(first);
  const second = await start();

  expect([modeOf(first.data), modeOf(path)]).toStrictEqual([0o700, 0o600]);
  expect(secrets).toMatchObject({ name: userInfo().username, token: tokenOf(first) });
  expect(text).toMatch(/"subject":"[\w-]{43}".*"key":"[\w-]{64}"/u);
  expect(tokenOf(second)).toBe(tokenOf(first));
  expect(readFileSync(path, "utf8")).toBe(text);
});

test("an agent lists the tools, and the types of the server", async () => {
  const { start } = await newPlace();
  const agent = await clientOf(await start());
  const { tools } = await agent.listTools();
  const { structuredContent } = await agent.callTool({ name: "types_list", arguments: {} });

  expect(tools.map(({ name }) => name)).toContain("pages_publish");
  expect(structuredContent).toStrictEqual({ types: [] });
});

/** Publishes a page that anyone with its link may read, and resolves with the link. */
const publish = async (command: Command): Promise<string> => {
  const agent = await clientOf(command);
  await agent.callTool({ name: "pages_publish", arguments: { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Page", content: { kind: "html", html: HTML } } });
  const { structuredContent } = await agent.callTool({ name: "pages_set_access", arguments: { opId: op(2), pageId: PAGE, access: "link-read" } });
  await agent.close();
  return resultOf(TOOL_SCHEMAS.pages_set_access.result, { kind: "result", result: structuredContent }).url;
};

/** The address of the frame of a page, for an anonymous viewer. */
const frameOf = async (port: number, url: string): Promise<URL> => {
  const headers = { host: `localhost:${port}`, origin: `http://localhost:${port}`, "content-type": "application/json" };
  const { text } = await ask({ port, path: "/open", method: "POST", headers, body: JSON.stringify({ url, requestId: "request" }) });
  const answer: unknown = JSON.parse(text);
  return new URL(String(isObject(answer) && isObject(answer.result) ? answer.result.src : text));
};

test("a page an agent published is there for a browser, after a restart too", async () => {
  const { start } = await newPlace();
  const first = await start();
  const url = await publish(first);
  await stopped(first);
  const { port } = await start();
  const shell = await ask({ port, path: new URL(url).pathname });
  const src = await frameOf(port, url);
  const frame = await ask({ port, path: src.pathname, headers: { host: src.host } });

  expect(shell.status).toBe(200);
  expect(src.host).toBe(`${PAGE}.localhost:${port}`);
  expect(frame).toStrictEqual({ status: 200, text: HTML });
});

test.each([
  ["shell.js", ASSETS.shellJs],
  ["shell.css", ASSETS.shellCss],
  ["signin.js", ASSETS.signinJs],
])("it serves the %s it finds at its start", async (name, text) => {
  const { start } = await newPlace();
  const { port } = await start();

  await expect(ask({ port, path: `/assets/${name}` })).resolves.toStrictEqual({ status: 200, text });
});
