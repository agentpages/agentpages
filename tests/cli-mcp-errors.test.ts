import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { connectOverStdio, jsonLine, mcpArgs, mcpOutcome, newMcpSetup, parsedLines, startMcpRun } from "./support/cli-mcp.ts";
import { newPlace, stopped } from "./support/cli.ts";
import { until } from "./support/sockets.ts";

test("[CMD-17] clears a stale start.lock whose PID is dead", async () => {
  const { folder, port, data, server } = await newMcpSetup("stale");
  const lockPath = join(data, "start.lock");
  mkdirSync(lockPath, { recursive: true, mode: 0o700 });
  writeFileSync(join(lockPath, "pid"), "99999999");
  const { client, mcp } = await connectOverStdio({ folder, args: mcpArgs(port, data), startServer: server.startServer, openBrowser: () => {} });
  await client.listTools();
  await client.close();

  expect(await mcp.exit).toBe(0);
  expect(server.calls).toHaveLength(1);
});

const runningServerMcp = async (extra: { initialInput?: string; endImmediately?: boolean; startServer?: () => { exited: Promise<number | null>; detach: () => void } } = {}) => {
  const { folder, start } = await newPlace();
  const server = await start();
  const mcp = startMcpRun({ folder, args: mcpArgs(server.port, server.data), openBrowser: () => {}, ...extra });
  return { server, mcp };
};

test("[CMD-17] fails cleanly when another agentpages instance holds the port with a different token", async () => {
  const { folder, start } = await newPlace();
  const other = await start();
  const opened: string[] = [];
  let spawned = 0;
  const mcp = startMcpRun({
    folder,
    args: mcpArgs(other.port, join(folder, "other-data")),
    startServer: () => {
      spawned += 1;
      return { exited: Promise.resolve(1), detach: () => {} };
    },
    openBrowser: (url) => {
      opened.push(url);
    },
  });

  expect(await mcpOutcome(mcp)).toMatchObject({ code: 1, stdout: [], stderr: expect.stringContaining("secrets.json") as unknown });
  expect(spawned).toBe(0);
  expect(opened).toStrictEqual([]);
});

test.each([
  { label: "404", status: 404, body: "not found" },
  { label: "200 HTML", status: 200, body: "<html>nope</html>" },
])("[CMD-17] fails cleanly when a non-agentpages HTTP server returns $label on the port", async ({ status, body }) => {
  const { folder, port, data } = await newMcpSetup("foreign");
  const httpServer = createServer((_req, res) => {
    res.writeHead(status, { "content-type": "text/html" });
    res.end(body);
  });
  await new Promise<void>((resolve) => {
    httpServer.listen(port, "127.0.0.1", resolve);
  });
  onTestFinished(() => {
    httpServer.close();
  });

  expect(await mcpOutcome(startMcpRun({ folder, args: mcpArgs(port, data), openBrowser: () => {} }))).toMatchObject({
    code: 1,
    stdout: [],
    stderr: expect.stringContaining("--port") as unknown,
  });
});

test("[CMD-17] fails fast when the background server exits before becoming ready", async () => {
  const { folder, port, data } = await newMcpSetup("early-exit");
  const mcp = startMcpRun({ folder, args: mcpArgs(port, data), startServer: () => ({ exited: Promise.resolve(2), detach: () => {} }), openBrowser: () => {} });

  expect(await mcpOutcome(mcp)).toMatchObject({ code: 1, stdout: [], stderr: expect.stringContaining("code 2") as unknown });
});

test("[CMD-17] succeeds when a spawned server exits after another instance with the same token wins the port", async () => {
  const { mcp } = await runningServerMcp({
    initialInput: jsonLine({ jsonrpc: "2.0", id: 1, method: "ping" }),
    endImmediately: true,
    startServer: () => ({ exited: Promise.resolve(1), detach: () => {} }),
  });

  expect(await mcp.exit).toBe(0);
  expect(parsedLines(mcp.stdoutLines)).toStrictEqual([{ jsonrpc: "2.0", id: 1, result: {} }]);
});

test("[CMD-17] leaves a corrupt secrets.json untouched and writes nothing to stdout", async () => {
  const { folder, data } = await newMcpSetup("bad");
  mkdirSync(data, { recursive: true, mode: 0o700 });
  const path = join(data, "secrets.json");
  writeFileSync(path, '{"token":"short"');

  expect(await mcpOutcome(startMcpRun({ folder, args: ["--data", data], openBrowser: () => {} }))).toMatchObject({
    code: 1,
    stdout: [],
    stderr: expect.stringContaining("secrets.json") as unknown,
  });
  expect(readFileSync(path, "utf8")).toBe('{"token":"short"');
});

test("[CMD-17] forwards HTTP 400 JSON-RPC errors and reports mid-session disconnects only for requests", async () => {
  const { server, mcp } = await runningServerMcp();
  mcp.stdin.write(jsonLine({ jsonrpc: "2.0", id: 9, method: "initialize", params: { _meta: { "mcp.protocolVersion": "2026-07-28" } } }));
  await until(() => parsedLines(mcp.stdoutLines).length === 1);
  await stopped(server);
  mcp.stdin.write(jsonLine({ jsonrpc: "2.0", method: "notifications/initialized" }));
  mcp.stdin.write(jsonLine({ jsonrpc: "2.0", id: 10, method: "ping" }));
  mcp.stdin.end();
  const code = await mcp.exit;

  expect(code).toBe(0);
  expect(parsedLines(mcp.stdoutLines)).toMatchObject([
    { jsonrpc: "2.0", id: 9, error: { code: expect.any(Number) as unknown } },
    { jsonrpc: "2.0", id: 10, error: { code: -32603 } },
  ]);
});

test.each(["SIGINT", "SIGTERM"] as const)("[CMD-17] %s exits cleanly while stdin is open and idle", async (name) => {
  const { mcp } = await runningServerMcp();
  await until(() => mcp.stderrText() === "");
  mcp.signal(name);
  const code = await mcp.exit;
  mcp.stdin.end();

  expect(code).toBe(0);
});

test("[CMD-17] closing empty stdin while startup is pending aborts startup and exits 0", async () => {
  const { folder, port, data } = await newMcpSetup("pending");
  const mcp = startMcpRun({ folder, args: mcpArgs(port, data), startServer: () => ({ exited: new Promise(() => {}), detach: () => {} }), openBrowser: () => {} });
  mcp.stdin.end();

  expect(await mcp.exit).toBe(0);
  expect(mcp.stderrText()).toBe("");
});

test("[CMD-17] default spawnServer invokes entry with the CLI flags and reports early exit", async () => {
  const { folder, port, data } = await newMcpSetup("spawn-data");
  const entry = join(folder, "fake-entry.mjs");
  const argsFile = join(folder, "args.json");
  writeFileSync(entry, `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify(process.argv.slice(2))); process.exit(3);\n`);
  const mcp = startMcpRun({ folder, args: [...mcpArgs(port, data), "--max-wait", "7"], entry, openBrowser: () => {} });

  expect(await mcpOutcome(mcp)).toMatchObject({ code: 1, stdout: [], stderr: expect.stringContaining("code 3") as unknown });
  expect(JSON.parse(readFileSync(argsFile, "utf8"))).toStrictEqual(["--port", String(port), "--data", data, "--max-wait", "7"]);
});
