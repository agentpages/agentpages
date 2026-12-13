import { once } from "node:events";
import { Agent } from "node:http";
import { expect, test, vi } from "vitest";
import { wrongHost } from "./support/app.ts";
import { newPlace } from "./support/cli.ts";
import { ask, socketTo, until } from "./support/sockets.ts";
import { besides } from "./support/sqlite.ts";

test.each([
  ["evil.test", "/signin"],
  ["127.0.0.1", "/signin"],
  ["evil.test", "//localhost/signin"],
])("[SEC-7] a request to the host %s for %s is refused", async (host, path) => {
  const { start } = await newPlace();
  const { port } = await start();
  const options = { port, path: path.replace("localhost", `localhost:${port}`), headers: { host: `${host}:${port}` } };

  await expect(ask(options)).resolves.toStrictEqual({ status: 403, text: wrongHost(`http://localhost:${port}`, `http://${host}:${port}`) });
});

test("[CMD-13] a request whose host is none ends its connection", async () => {
  const { start } = await newPlace();
  const { port } = await start();
  const socket = await socketTo(port, "GET /signin HTTP/1.1\r\nHost: a b\r\n\r\n");
  await once(socket, "close");
  const after = await ask({ port, path: "/signin" });

  expect(socket.bytesRead).toBe(0);
  expect(after.status).toBe(200);
});

const head = (port: number, length: string): string =>
  [
    "POST /open HTTP/1.1",
    `host: localhost:${port}`,
    `origin: http://localhost:${port}`,
    "content-type: application/json",
    length,
    "\r\n",
  ].join("\r\n");

test("[CMD-13] a request whose sender goes away leaves the server as it is", async () => {
  const { start } = await newPlace();
  const { port, logged } = await start();
  const socket = await socketTo(port, `${head(port, "content-length: 9")}{`);
  await ask({ port, path: "/signin" });
  socket.destroy();
  await until(() => logged().length > 1);
  const after = await ask({ port, path: "/signin" });

  expect(logged()[1]).toMatchObject({ route: "open", status: 500 });
  expect(after.status).toBe(200);
});

const BYTES = 20 * 1_048_576;

test.each([
  ["says its length", `content-length: ${BYTES}`, (body: string): string => body],
  ["comes in chunks", "transfer-encoding: chunked", (body: string): string => `${BYTES.toString(16)}\r\n${body}\r\n0\r\n\r\n`],
])("[STORE-6] a body that is too large and %s answers 413, and its connection goes on", async (_, ...[length, framed]) => {
  const { start } = await newPlace();
  const { port } = await start();
  const socket = await socketTo(port, `${head(port, length)}${framed(" ".repeat(BYTES))}GET /signin HTTP/1.1\r\nhost: localhost:${port}\r\n\r\n`);
  const received: string[] = [];
  socket.on("data", (bytes) => {
    received.push(String(bytes));
  });
  await until(() => received.join("").includes("</html>"));
  socket.destroy();

  expect(received.join("").match(/HTTP\/1.1 \d+/gu)).toStrictEqual(["HTTP/1.1 413", "HTTP/1.1 200"]);
});

test.each(["SIGINT", "SIGTERM"] as const)("[CMD-4] %s ends it at once while its connections are idle, and closes its database", async (name) => {
  const { start } = await newPlace();
  const { port, database, signal, exit } = await start();
  const agent = new Agent({ keepAlive: true });
  await ask({ port, agent, path: "/signin" });
  const open = besides(database);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  signal(name);
  const code = await exit;
  agent.destroy();

  expect(code).toBe(0);
  expect(open).not.toStrictEqual([]);
  expect(besides(database)).toStrictEqual([]);
  await expect(socketTo(port, "")).rejects.toThrow("ECONNREFUSED");
  expect(vi.getTimerCount()).toBe(0);
});

test("[CMD-4] it gives a request that came before the signal 5 seconds to end", async () => {
  const { start } = await newPlace();
  const { port, signal, exit } = await start();
  const socket = await socketTo(port, "POST /open HTTP/1.1\r\n");
  const closed = once(socket, "close");
  await ask({ port, path: "/signin" });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  signal("SIGTERM");
  await until(() => vi.getTimerCount() > 0);
  await vi.advanceTimersByTimeAsync(4999);
  const before = socket.closed;
  await vi.advanceTimersByTimeAsync(1);
  await closed;

  expect(before).toBe(false);
  await expect(exit).resolves.toBe(0);
});
