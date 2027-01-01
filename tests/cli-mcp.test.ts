import { readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { Revision } from "./support/app.ts";
import { connectOverStdio, isRecord, jsonLine, mcpArgs, newMcpSetup, parsedLines, startMcpRun } from "./support/cli-mcp.ts";
import { ended, newPlace, tokenOf } from "./support/cli.ts";
import { until } from "./support/sockets.ts";
import { publishing } from "./support/store.ts";

const modeOf = (path: string): number => statSync(path).mode % 0o1000;

const pushTo = (list: string[]): ((url: string) => void) => (url) => {
  list.push(url);
};

const throwNoBrowser = (): void => {
  throw new Error("no browser");
};

test.each<Revision>(["2025-11-25", "2026-07-28"])("[CMD-17] relays MCP %s over stdio to the running server without leaking non-JSON to stdout", async (revision) => {
  const { folder, start } = await newPlace();
  const server = await start();
  const opened: string[] = [];
  const { client, mcp } = await connectOverStdio({ folder, args: mcpArgs(server.port, server.data), openBrowser: pushTo(opened) }, revision);
  const { tools } = await client.listTools();
  const publish = await client.callTool({ name: "pages_publish", arguments: publishing({ page: 1, baseVersion: 0, op: 1 }) });
  const type = await client.callTool({ name: "types_get", arguments: { typeId: "doc" } });
  const version = client.getNegotiatedProtocolVersion();
  await client.close();

  expect(await mcp.exit).toBe(0);
  expect(version).toBe(revision);
  expect(tools.map(({ name }) => name)).toContain("pages_publish");
  expect(publish.structuredContent).toMatchObject({ pageId: expect.any(String) as unknown });
  expect(type.structuredContent).toMatchObject({ typeId: "doc" });
  expect(opened).toStrictEqual([`http://localhost:${server.port}/signin#${tokenOf(server)}`]);
  expect(parsedLines(mcp.stdoutLines).every((line) => "jsonrpc" in line)).toBe(true);
  expect(mcp.stderrText()).toBe("");
});

test("[CMD-17] auto-starts the local server in the background on an empty data directory with private file modes", async () => {
  const { folder, port, data, server } = await newMcpSetup("fresh");
  const opened: string[] = [];
  const { client, mcp } = await connectOverStdio({ folder, args: mcpArgs(port, data), startServer: server.startServer, openBrowser: pushTo(opened) });
  const { tools } = await client.listTools();
  await client.close();
  const saved: unknown = JSON.parse(readFileSync(join(data, "secrets.json"), "utf8"));

  expect(await mcp.exit).toBe(0);
  expect(tools.map(({ name }) => name)).toContain("pages_publish");
  expect(server.calls).toStrictEqual([["--port", String(port), "--data", data, "--max-wait", "25"]]);
  expect(server.detached()).toBe(1);
  expect([modeOf(data), modeOf(join(data, "secrets.json")), modeOf(join(data, "signed-in"))]).toStrictEqual([0o700, 0o600, 0o600]);
  expect(saved).toMatchObject({ token: expect.stringMatching(/^[\w-]{43}$/u) as unknown });
  expect(opened).toHaveLength(1);
});

test("[CMD-17] buffers piped messages written before startup completes and exits cleanly after draining", async () => {
  const { folder, port, data, server } = await newMcpSetup("piped");
  const request = { jsonrpc: "2.0", id: 7, method: "tools/list", params: {} };
  const mcp = startMcpRun({
    folder,
    args: mcpArgs(port, data),
    initialInput: jsonLine(request),
    endImmediately: true,
    startServer: server.startServer,
    openBrowser: () => {},
  });

  expect(await mcp.exit).toBe(0);
  expect(parsedLines(mcp.stdoutLines)).toMatchObject([{ jsonrpc: "2.0", id: 7, result: { tools: expect.any(Array) as unknown } }]);
  expect(mcp.stderrText()).toBe("");
});

test("[CMD-17] concurrent launches start one server, share one token, and open the browser once", async () => {
  const { folder, port, data, server } = await newMcpSetup("shared");
  const opened: string[] = [];
  const initialInput = jsonLine({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
  const runs = Array.from({ length: 5 }, () =>
    startMcpRun({ folder, args: mcpArgs(port, data), initialInput, endImmediately: true, startServer: server.startServer, openBrowser: pushTo(opened) }),
  );
  const codes = await Promise.all(runs.map(({ exit }) => exit));
  const replies = runs.map(({ stdoutLines }) => parsedLines(stdoutLines));

  expect(codes).toStrictEqual([0, 0, 0, 0, 0]);
  expect(server.calls).toHaveLength(1);
  expect(opened).toHaveLength(1);
  expect(replies).toMatchObject(Array.from({ length: 5 }, () => [{ jsonrpc: "2.0", id: 1, result: { tools: expect.any(Array) as unknown } }]));
});

const tokenInFile = (data: string): string => {
  const saved: unknown = JSON.parse(readFileSync(join(data, "secrets.json"), "utf8"));
  return isRecord(saved) ? String(saved.token) : "";
};

test("[CMD-17] a failed browser open clears signed-in and logs a token-free hint so the next run retries", async () => {
  const { folder, port, data, server } = await newMcpSetup("once");
  const first = await connectOverStdio({ folder, args: mcpArgs(port, data), startServer: server.startServer, openBrowser: throwNoBrowser });
  const firstCount = (await first.client.listTools()).tools.length;
  await first.client.close();
  await until(() => first.mcp.stderrText().includes("agentpages signin"));
  const token = tokenInFile(data);
  const openedAgain: string[] = [];
  const second = await connectOverStdio({ folder, args: mcpArgs(port, data), startServer: server.startServer, openBrowser: pushTo(openedAgain) });
  await second.client.listTools();
  await second.client.close();
  const openedThird: string[] = [];
  const third = await connectOverStdio({ folder, args: mcpArgs(port, data), startServer: server.startServer, openBrowser: pushTo(openedThird) });
  await third.client.listTools();
  await third.client.close();

  expect(firstCount).toBeGreaterThan(0);
  expect(first.mcp.stderrText()).not.toContain(token);
  expect(server.calls).toHaveLength(1);
  expect(openedAgain).toStrictEqual([`http://localhost:${port}/signin#${token}`]);
  expect(openedThird).toStrictEqual([]);
});

test("[CMD-17] rotating secrets.json opens the browser again with the new token, and agentpages signin prints the link", async () => {
  const { folder, port, data, server } = await newMcpSetup("rotate");
  const firstOpened: string[] = [];
  const first = await connectOverStdio({ folder, args: mcpArgs(port, data), startServer: server.startServer, openBrowser: pushTo(firstOpened) });
  const firstToken = tokenInFile(data);
  await first.client.close();
  const printed = await ended({ folder, args: ["signin", ...mcpArgs(port, data)] });
  await server.stopAll();
  rmSync(join(data, "secrets.json"));
  const nextOpened: string[] = [];
  const next = await connectOverStdio({ folder, args: mcpArgs(port, data), startServer: server.startServer, openBrowser: pushTo(nextOpened) });
  const secondToken = tokenInFile(data);
  await next.client.close();

  expect(printed).toStrictEqual({ code: 0, said: "", output: `http://localhost:${port}/signin#${firstToken}\n` });
  expect(firstOpened).toStrictEqual([`http://localhost:${port}/signin#${firstToken}`]);
  expect(secondToken).not.toBe(firstToken);
  expect(nextOpened).toStrictEqual([`http://localhost:${port}/signin#${secondToken}`]);
});
