import { once } from "node:events";
import { Agent, request } from "node:http";
import { expect, onTestFinished, test, vi } from "vitest";
import { publish } from "./support/cli-page.ts";
import { type Command, newPlace } from "./support/cli.ts";
import { ask, until } from "./support/sockets.ts";
import { HTML } from "./support/store.ts";

const HEADS = { version: 1, seq: 0, comments: 0 };

const postTo = (port: number): object => ({
  port,
  path: "/host",
  method: "POST",
  headers: { host: `localhost:${port}`, origin: `http://localhost:${port}`, "content-type": "application/json" },
});

const WAIT_MS = 20_000;

const headsOf = (url: string): string => JSON.stringify({ operation: "pages_heads", requestId: "heads", input: { url, after: HEADS, waitMs: WAIT_MS } });

/** The command with a page that nobody changes, and the link of the page. */
const serving = async (more: string[] = []): Promise<{ command: Command; url: string }> => {
  const { start } = await newPlace();
  const command = await start(undefined, more);
  return { command, url: await publish(command, { kind: "html", html: HTML }) };
};

/** Resolves with what `send` returns once the command holds `count` requests. It sets a timer for the end of each. */
const onceHeld = async <Asked extends object>(count: number, send: () => Asked): Promise<Asked> => {
  const timed = vi.spyOn(globalThis, "setTimeout");
  const asked = send();
  await until(() => timed.mock.calls.filter(([, ms]) => ms === WAIT_MS).length === count);
  timed.mockRestore();
  return asked;
};

const headsIn = ({ logged }: Command): unknown[] => logged().filter((record) => JSON.stringify(record).includes('"pages_heads"'));

test("[HOST-14] the command looks for what another one on its data changed, ten times a second", async () => {
  const repeated = vi.spyOn(globalThis, "setInterval");
  await serving();
  const everyMs = repeated.mock.calls.map(([, ms]) => ms);
  repeated.mockRestore();

  expect(everyMs).toContain(100);
});

test("[HOST-17] a held request ends when its connection closes, before its time is up", async () => {
  const { command, url } = await serving();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const asked = await onceHeld(1, () => request({ host: "127.0.0.1", ...postTo(command.port) }).end(headsOf(url)));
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
  const held = await onceHeld(20, () => Array.from({ length: 20 }, () => ask({ ...postTo(command.port), port: command.port, agent, body: headsOf(url) })));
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
  await ask({ port: command.port, path: "/signin" });
  const second = await isReused(command.port, agent);
  agent.destroy();

  expect([first, second]).toStrictEqual([false, true]);
});
