import { readFileSync, statSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ASSETS } from "./support/app.ts";
import { clientOf, DOC_VIEW, newPlace, stopped, tokenOf } from "./support/cli.ts";
import { docTypeOfCommand } from "./support/doc-type.ts";
import { ask } from "./support/sockets.ts";
import { PAGE, publishing } from "./support/store.ts";

test.each([
  ["on", undefined],
  ["off. Install the browser, about 100 MB: pnpm exec playwright install --only-shell chromium", "browserType.launch: Executable doesn't exist at /there"],
  ["off. The browser does not start: No usable sandbox!", "No usable sandbox!"],
])("[CMD-1] a command that listens says where, how to connect an agent and a browser, and whether pictures are on: %s", async (pictures, complaint) => {
  const { start } = await newPlace(complaint);
  const command = await start();
  const origin = `http://localhost:${command.port}`;
  const token = tokenOf(command);

  expect(token).toMatch(/^[\w-]{43}$/u);
  expect(command.said()).toBe(`agentpages 0.1 on ${origin}
Data: ${command.data}
Pictures: ${pictures}

Connect Claude Code:
  claude mcp add --transport http agentpages ${origin}/mcp --header "Authorization: Bearer ${token}"

Sign in your browser, once:
  ${origin}/signin#${token}
`);
});

test.each(["127.0.0.1", "::1"])("[CMD-5] it listens on %s, and logs each request as a line of JSON", async (host) => {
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

test("[CMD-12] an agent lists the tools, and can use the type of a document", async () => {
  const { start } = await newPlace();
  const agent = await clientOf(await start());
  const { tools } = await agent.listTools();
  const { structuredContent } = await agent.callTool({ name: "types_get", arguments: { typeId: "doc" } });

  expect(tools.map(({ name }) => name)).toContain("pages_publish");
  expect(structuredContent).toMatchObject(docTypeOfCommand(DOC_VIEW));
});

test.each([
  ["shell.js", ASSETS.shellJs],
  ["shell.css", ASSETS.shellCss],
  ["signin.js", ASSETS.signinJs],
])("[CMD-9] it serves the %s it finds at its start", async (name, text) => {
  const { start } = await newPlace();
  const { port } = await start();

  await expect(ask({ port, path: `/assets/${name}` })).resolves.toStrictEqual({ status: 200, text });
});

test.each<[boolean, string | undefined, unknown[]]>([
  [true, undefined, []],
  [false, "No usable sandbox!", [{ at: expect.stringMatching(/Z$/u) as unknown, source: "browser", cause: "No usable sandbox!" }]],
])("[RENDER-3] an agent can take pictures exactly when a browser runs on the computer, and the log says why none does: %s", async (able, ...[complaint, problems]) => {
  const { start } = await newPlace(complaint);
  const command = await start();
  const { tools } = await (await clientOf(command)).listTools();

  expect(tools.some(({ name }) => name === "pages_render")).toBe(able);
  expect(command.output().split("\n").filter((line) => line.includes('"browser"')).map((line): unknown => JSON.parse(line))).toStrictEqual(problems);
});

test("[RENDERER-1] each picture is taken by a browser of its own, which may reach the origin of the server", async () => {
  const { start } = await newPlace();
  const command = await start();
  const client = await clientOf(command);
  await client.callTool({ name: "pages_publish", arguments: publishing({ page: 1, baseVersion: 0, op: 1 }) });
  const { structuredContent } = await client.callTool({ name: "pages_render", arguments: { pageId: PAGE } });
  const origin = `http://localhost:${command.port}`;

  expect(structuredContent).toMatchObject({ error: "Unavailable" });
  expect(command.browsers).toStrictEqual([origin, origin]);
});
