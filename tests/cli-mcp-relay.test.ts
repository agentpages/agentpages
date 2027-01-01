import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { join } from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import { isRecord, jsonLine, mcpArgs, mcpOutcome, newMcpSetup, parsedLines, startMcpRun } from "./support/cli-mcp.ts";
import { until } from "./support/sockets.ts";

const makeDataWithToken = (data: string, token = "t".repeat(43)): void => {
  mkdirSync(data, { recursive: true, mode: 0o700 });
  writeFileSync(join(data, "secrets.json"), JSON.stringify({ subject: "s", name: "n", token, key: "k".repeat(64) }), { mode: 0o600 });
};

const listenHttp = async (port: number, handler: (req: IncomingMessage, res: ServerResponse) => void): Promise<void> => {
  const server = createServer(handler);
  await new Promise<void>((resolve) => {
    server.listen(port, "127.0.0.1", resolve);
  });
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
};

type FakeMcpHandler = (body: Record<string, unknown>, exchange: { req: IncomingMessage; res: ServerResponse }) => void;

const sendJson = (res: ServerResponse, payload: Record<string, unknown>): void => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
};

const listenFakeMcp = (port: number, onRpc: FakeMcpHandler): Promise<void> =>
  listenHttp(port, (req, res) => {
    if (req.method === "GET" && req.url === "/signin") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end('<script src="/assets/signin.js"></script>');
      return;
    }
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    req.on("end", () => {
      const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const body = isRecord(value) ? value : {};
      if (body.method === "ping") sendJson(res, { jsonrpc: "2.0", id: body.id, result: {} });
      else onRpc(body, { req, res });
    });
  });

const exitedServer = (code: number) => () => ({ exited: Promise.resolve(code), detach: () => {} });

test("[CMD-17] never hangs when a TCP listener accepts and never responds", async () => {
  const { folder, port, data } = await newMcpSetup("hang");
  makeDataWithToken(data);
  const hanging = createTcpServer();
  await new Promise<void>((resolve) => {
    hanging.listen(port, "127.0.0.1", resolve);
  });
  onTestFinished(() => {
    hanging.close();
  });
  const mcp = startMcpRun({ folder, args: mcpArgs(port, data), startServer: exitedServer(1), openBrowser: () => {} });

  expect(await mcpOutcome(mcp)).toMatchObject({ code: 1, stdout: [], stderr: expect.stringContaining("exited before it was ready") as unknown });
});

test("[CMD-17] fails with exit 1 instead of 0 when the server never becomes ready before the deadline", async () => {
  const { folder, port, data } = await newMcpSetup("deadline");
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const neverEnds = new Promise<number | null>(() => {});
  const mcp = startMcpRun({ folder, args: mcpArgs(port, data), startServer: () => ({ exited: neverEnds, detach: () => {} }), openBrowser: () => {} });
  await vi.advanceTimersByTimeAsync(31_000);

  expect(await mcpOutcome(mcp)).toMatchObject({ code: 1, stdout: [], stderr: expect.stringContaining("did not become ready in time") as unknown });
});

test("[CMD-17] never sends the bearer token to a foreign server on the port", async () => {
  const { folder, port, data } = await newMcpSetup("no-leak");
  makeDataWithToken(data);
  const seenAuth: (string | undefined)[] = [];
  await listenHttp(port, (req, res) => {
    seenAuth.push(req.headers.authorization);
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<html>not agentpages</html>");
  });

  const outcome = await mcpOutcome(startMcpRun({ folder, args: mcpArgs(port, data), openBrowser: () => {} }));

  expect(outcome).toMatchObject({ code: 1, stdout: [] });
  expect(seenAuth).toStrictEqual([undefined]);
});

test("[CMD-17] aborts an in-flight request on notifications/cancelled and suppresses its late reply", async () => {
  const { folder, port, data } = await newMcpSetup("cancel");
  makeDataWithToken(data);
  let sawRequest = false;
  let aborted = false;
  await listenFakeMcp(port, (_body, { req }) => {
    sawRequest = true;
    req.on("close", () => {
      aborted = true;
    });
  });
  const mcp = startMcpRun({ folder, args: mcpArgs(port, data), openBrowser: () => {} });
  mcp.stdin.write(jsonLine({ jsonrpc: "2.0", id: 42, method: "tools/list", params: {} }));
  await until(() => sawRequest);
  mcp.stdin.write(jsonLine({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 42 } }));
  await until(() => aborted);
  mcp.stdin.end();

  expect(await mcp.exit).toBe(0);
  expect(aborted).toBe(true);
  expect(mcp.stdoutLines).toStrictEqual([]);
});

const answerSseEdge: FakeMcpHandler = (body, { res }) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  if (body.id === 1) {
    res.end();
    return;
  }
  res.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { ok: true } })}\n\n`, () => {
    setTimeout(() => {
      res.destroy(new Error("boom"));
    }, 20);
  });
};

const resultForMethod = (method: unknown): Record<string, unknown> =>
  method === "initialize" ? { protocolVersion: "2025-11-25", capabilities: {}, serverInfo: { name: "fake", version: "1" } } : {};

const startPipe = ({ folder, port, data }: { folder: string; port: number; data: string }, initialInput: string) =>
  startMcpRun({ folder, args: mcpArgs(port, data), initialInput, endImmediately: true, openBrowser: () => {} });

test("[CMD-17] sends exactly one reply when SSE closes empty or drops after answering", async () => {
  const { folder, port, data } = await newMcpSetup("sse-edge");
  makeDataWithToken(data);
  await listenFakeMcp(port, answerSseEdge);
  const first = jsonLine({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
  const second = jsonLine({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
  const mcp = startPipe({ folder, port, data }, `${first}${second}`);

  const outcome = await mcpOutcome(mcp);

  expect(outcome.code).toBe(0);
  expect(parsedLines(outcome.stdout)).toMatchObject([
    { jsonrpc: "2.0", id: 1, error: { code: -32_603 } },
    { jsonrpc: "2.0", id: 2, result: { ok: true } },
  ]);
});

test("[CMD-17] remembers the 2025-11-25 protocol version header and flushes a final line without newline", async () => {
  const { folder, port, data } = await newMcpSetup("version-header");
  makeDataWithToken(data);
  const seenVersions: (string | string[] | undefined)[] = [];
  await listenFakeMcp(port, (body, { req, res }) => {
    seenVersions.push(req.headers["mcp-protocol-version"]);
    sendJson(res, { jsonrpc: "2.0", id: body.id, result: resultForMethod(body.method) });
  });
  const mcp = startMcpRun({ folder, args: mcpArgs(port, data), openBrowser: () => {} });
  mcp.stdin.write(jsonLine({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "c", version: "1" } } }));
  await until(() => parsedLines(mcp.stdoutLines).length === 1);
  mcp.stdin.end(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));

  expect(await mcp.exit).toBe(0);
  expect(seenVersions).toStrictEqual([undefined, "2025-11-25"]);
  expect(parsedLines(mcp.stdoutLines)).toMatchObject([{ id: 1 }, { id: 2, result: {} }]);
});
