import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { once } from "node:events";
import { Agent, Server } from "node:http";
import type { Socket } from "node:net";
import { expect, onTestFinished, test, vi } from "vitest";
import { wrongHost } from "./support/app.ts";
import { type Command, newPlace } from "./support/cli.ts";
import { isObject } from "./support/json.ts";
import { ask, receivedBy, socketTo, until } from "./support/sockets.ts";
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
  const received = receivedBy(socket);
  await until(() => received().includes("</html>"));
  socket.destroy();

  expect(received().match(/HTTP\/1.1 \d+/gu)).toStrictEqual(["HTTP/1.1 413", "HTTP/1.1 200"]);
});

/** What Node tells when a server has read the head of a request. */
const ARRIVAL = "http.server.request.start";

const isServer = (value: unknown): value is Server => value instanceof Server;

/** The servers that get a request from now on, in this test. */
const asked = (): Set<Server> => {
  const servers = new Set<Server>();
  const add = (message: unknown): void => {
    if (isObject(message) && isServer(message.server)) servers.add(message.server);
  };
  subscribe(ARRIVAL, add);
  onTestFinished(() => void unsubscribe(ARRIVAL, add));
  return servers;
};

const listeningOf = (servers: Set<Server>): boolean[] => [...servers].map(({ listening }) => listening);

test.each(["SIGINT", "SIGTERM"] as const)("[CMD-4] %s ends it at once while its connections are idle, and closes its database", async (name) => {
  const { start } = await newPlace();
  const { port, database, signal, exit } = await start();
  const agent = new Agent({ keepAlive: true });
  const servers = asked();
  await ask({ port, agent, path: "/signin" });
  await ask({ port, agent, path: "/signin", host: "::1" });
  const before = { listening: listeningOf(servers), files: besides(database) };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  signal(name);
  const code = await exit;
  agent.destroy();

  expect(code).toBe(0);
  expect(before).toStrictEqual({ listening: [true, true], files: expect.arrayContaining([expect.any(String)]) as unknown });
  expect({ listening: listeningOf(servers), files: besides(database) }).toStrictEqual({ listening: [false, false], files: [] });
  expect(vi.getTimerCount()).toBe(0);
});

/** The command, and a connection that sent it part of a request. */
const asking = async (part: (port: number) => string): Promise<{ command: Command; socket: Socket }> => {
  const { start } = await newPlace();
  const command = await start();
  return { command, socket: await socketTo(command.port, part(command.port)) };
};

/** Tells the command to stop while it has a request, and resolves once it closes its server. The timers of the test stand still from then on. */
const closing = async ({ port, signal }: Command): Promise<void> => {
  await ask({ port, path: "/signin" });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  signal("SIGTERM");
  await until(() => vi.getTimerCount() > 0);
};

test("[CMD-4] it gives a request that came before the signal 5 seconds to end", async () => {
  const { command, socket } = await asking(() => "POST /open HTTP/1.1\r\n");
  const closed = once(socket, "close");
  await closing(command);
  await vi.advanceTimersByTimeAsync(4999);
  const before = socket.closed;
  await vi.advanceTimersByTimeAsync(1);
  await closed;

  expect(before).toBe(false);
  await expect(command.exit).resolves.toBe(0);
});

test("[CMD-4] it ends at once when it answered the last request that came before the signal", async () => {
  const servers = asked();
  const { command, socket } = await asking((port) => `${head(port, "content-length: 2")}{`);
  const received = receivedBy(socket);
  await closing(command);
  servers.forEach((server) => {
    server.keepAliveTimeout = 0;
  });
  const ended = once(socket, "close");
  socket.write("}");
  await ended;

  await expect(command.exit).resolves.toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  expect(received()).toMatch(/^HTTP\/1.1 \d+/u);
});
