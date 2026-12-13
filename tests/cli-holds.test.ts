import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { once } from "node:events";
import { Agent, type ClientRequest, request } from "node:http";
import { setTimeout as later } from "node:timers/promises";
import { expect, test, vi } from "vitest";
import { publish } from "./support/cli-page.ts";
import { type Command, newPlace } from "./support/cli.ts";
import { ask, type Got, until } from "./support/sockets.ts";
import { HTML } from "./support/store.ts";

const HEADS = { version: 1, seq: 0, comments: 0 };

const postTo = (port: number): object => ({
  port,
  path: "/host",
  method: "POST",
  headers: { host: `localhost:${port}`, origin: `http://localhost:${port}`, "content-type": "application/json" },
});

const headsOf = (url: string): string => JSON.stringify({ operation: "pages_heads", requestId: "heads", input: { url, after: HEADS, waitMs: 20_000 } });

/** The command with a page that nobody changes, and the link of the page. */
const serving = async (more: string[] = []): Promise<{ command: Command; url: string }> => {
  const { start } = await newPlace();
  const command = await start(undefined, more);
  return { command, url: await publish(command, { kind: "html", html: HTML }) };
};

/** Long enough for a request to be held. */
const HELD_MS = 100;

/** What Node tells when a server has read a request. */
const ARRIVAL = "http.server.request.start";

const headsIn = ({ logged }: Command): unknown[] => logged().filter((record) => JSON.stringify(record).includes('"pages_heads"'));

test("[HOST-14] the command looks for what another one on its data changed, ten times a second", async () => {
  const repeated = vi.spyOn(globalThis, "setInterval");
  await serving();
  const everyMs = repeated.mock.calls.map(([, ms]) => ms);
  repeated.mockRestore();

  expect(everyMs).toContain(100);
});

test("[HOST-17] a held request ends when its connection closes", async () => {
  const { command, url } = await serving();
  const asked: ClientRequest = request({ host: "127.0.0.1", ...postTo(command.port) });
  asked.end(headsOf(url));
  await later(HELD_MS);
  const before = headsIn(command);
  const gone = once(asked, "error");
  asked.destroy();
  await gone;
  await until(() => headsIn(command).length > 0);

  expect(before).toStrictEqual([]);
  expect(headsIn(command)).toMatchObject([{ method: "pages_heads", outcome: "ok" }]);
});

test("[CMD-2] [HOST-15] --max-wait is the longest the server holds a request", async () => {
  const { command, url } = await serving(["--max-wait", "0"]);
  const { text } = await ask({ ...postTo(command.port), port: command.port, body: headsOf(url) });

  expect(JSON.parse(text)).toMatchObject({ kind: "failure", failure: { error: "LimitExceeded" } });
});

test("[HOST-17] [CMD-4] the signal answers the held requests, and the command ends at once", async () => {
  const { command, url } = await serving();
  const agent = new Agent({ keepAlive: true });
  const arrived = vi.fn<() => void>();
  subscribe(ARRIVAL, arrived);
  const held: Promise<Got>[] = Array.from({ length: 20 }, () => ask({ ...postTo(command.port), port: command.port, agent, body: headsOf(url) }));
  await until(() => arrived.mock.calls.length === held.length);
  unsubscribe(ARRIVAL, arrived);
  await later(HELD_MS);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  command.signal("SIGTERM");
  const answers = (await Promise.all(held)).map(({ status, text }): unknown[] => [status, JSON.parse(text)]);

  expect(answers).toStrictEqual(held.map(() => [200, { kind: "result", result: HEADS }]));
  await expect(command.exit).resolves.toBe(0);
  agent.destroy();
});

/** Whether a request took a connection that had one before it. Resolves once its answer is read. */
const isReused = (port: number, agent: Agent): Promise<boolean> =>
  new Promise((resolve) => {
    const asked = request({ ...postTo(port), host: "127.0.0.1", agent }, (answer) => {
      answer.resume().once("end", () => { resolve(asked.reusedSocket); });
    });
    asked.end();
  });

test("[CMD-4] a command that runs keeps a connection for the next request", async () => {
  const { command } = await serving();
  const agent = new Agent({ keepAlive: true });
  const first = await isReused(command.port, agent);
  await later(HELD_MS);
  const second = await isReused(command.port, agent);
  agent.destroy();

  expect([first, second]).toStrictEqual([false, true]);
});
