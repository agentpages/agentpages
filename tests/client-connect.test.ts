import type { Client } from "@agentpages/client";
import { type HostCapability, METHOD_NOT_FOUND, PING, UI_INITIALIZE, UI_INITIALIZED, UI_OPEN_LINK, UI_TEARDOWN, type ViewThreads } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { admit, AT_REST, CAPABILITY, connected, failed, FEATURES, initialized, later, CLOSED, opening, type Opening, restAfterEnd, TIMEOUT_MS } from "./support/client.ts";

const { state, identity, files } = FEATURES;
const NO_FEATURES: HostCapability = { version: CAPABILITY.version, limits: CAPABILITY.limits, access: "read" };

test("[EXT-7] a view opens with ui/initialize at protocol version 2026-01-26, and says it is initialized once the host answered", async () => {
  const made = await opening();
  const { host } = made;
  const early = await host.unread();
  await admit(made);
  const client = await made.connecting;

  expect(made.opening).toStrictEqual({
    jsonrpc: "2.0",
    id: 1,
    method: UI_INITIALIZE,
    params: {
      appInfo: { name: "@agentpages/client", version: "0.1" },
      appCapabilities: {},
      protocolVersion: "2026-01-26",
    },
  });
  expect(early).toStrictEqual([]);
  expect(await host.unread()).toStrictEqual([{ jsonrpc: "2.0", method: UI_INITIALIZED }]);
  expect(client.capability).toStrictEqual(CAPABILITY);
});

test.each<[string, HostCapability]>([
  ["capability,threads,state,identity,files", CAPABILITY],
  ["capability,threads", NO_FEATURES],
  ["capability,threads,state", { ...NO_FEATURES, state }],
  ["capability,threads,identity", { ...NO_FEATURES, identity }],
  ["capability,threads,files", { ...NO_FEATURES, files }],
  ["capability,threads,presence", { ...NO_FEATURES, presence: { maxDataBytes: 1024, maxViews: 10 } }],
])("[EXT-3] a client has exactly %s when its host advertises exactly those features", async (keys, capability) => {
  const { client } = await connected(capability);

  expect(Object.keys(client).join(",")).toBe(keys);
  expect(client.capability).toStrictEqual(capability);
});

/** A client whose host opens links. */
const linking = async (): Promise<Opening & { client: Client }> => {
  const made = await opening();
  await made.host.reply(made.opening, { result: initialized(NO_FEATURES, { openLinks: {} }) });
  const client = await made.connecting;
  await made.host.next();
  return { ...made, client };
};

test("[EXT-9] a client asks its host once to open a link, and says whether the host took it", async () => {
  const { client, host, timers } = await linking();
  const taken = client.openLink?.("https://example.test/");
  const asked = await host.answer(UI_OPEN_LINK, {});
  const refused = client.openLink?.("https://example.test/");
  await host.refuse(UI_OPEN_LINK, { code: -32_000, message: "Link opening denied by user" });
  const unheard = client.openLink?.("https://example.test/");
  timers.advance(TIMEOUT_MS);

  expect(asked).toStrictEqual({ jsonrpc: "2.0", id: 2, method: "ui/open-link", params: { url: "https://example.test/" } });
  expect([await taken, await refused, await unheard]).toStrictEqual([true, false, false]);
  expect((await host.unread()).map(({ method }) => method)).toStrictEqual([UI_OPEN_LINK]);
});

test.each<[string, object]>([
  ["answers with an error", { error: failed("Internal") }],
  ["advertises no agentpages", { result: initialized(null) }],
  ["advertises what is no capability", { result: initialized({ version: "0.1" }) }],
])("[PKG-6] connect rejects when the host %s, and stops listening", async (_what, answer) => {
  const made = await opening();
  const { host } = made;
  await host.reply(made.opening, answer);

  await expect(made.connecting).rejects.toThrow(new Error("The host does not advertise agentpages."));
  await host.send({ jsonrpc: "2.0", id: "host-1", method: PING });
  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
});

test("[PKG-6] connect rejects when the host has not answered ui/initialize after 30 seconds", async () => {
  const { connecting, timers } = await opening();
  const outcome = connecting.then(
    () => "connected",
    (error: unknown) => error,
  );
  timers.advance(29_999);
  const before = await Promise.race([outcome, later()]);
  timers.advance(1);

  expect(before).toBeUndefined();
  expect(await outcome).toStrictEqual(new Error("The host does not advertise agentpages."));
});

test("[RPC-1] a view answers ping, before and after the handshake, and -32601 to a request it does not implement", async () => {
  const made = await opening();
  const { host } = made;
  const early = await host.ask(PING);
  await admit(made);
  await made.connecting;

  expect(early).toStrictEqual({ jsonrpc: "2.0", id: "host-1", result: {} });
  expect(await host.ask(PING)).toStrictEqual({ jsonrpc: "2.0", id: "host-2", result: {} });
  expect(await host.ask("agentpages/view/reveal", { collection: "slides", id: "one" })).toStrictEqual({
    jsonrpc: "2.0",
    id: "host-3",
    error: { code: METHOD_NOT_FOUND, message: expect.any(String) as unknown },
  });
});

test.each<[string, unknown]>([
  ["a reason", { reason: "closed" }],
  ["no params", undefined],
])("[EXT-8] a view answers ui/resource-teardown with %s by {}, then sends nothing and keeps no timer", async (_what, params) => {
  const made = await connected();
  const { host, client } = made;
  const got = client.identity?.get();
  await host.next();
  const answer = await host.ask(UI_TEARDOWN, params);
  const after = await client.identity?.get();

  expect(answer).toStrictEqual({ jsonrpc: "2.0", id: "host-1", result: {} });
  expect([await got, after]).toStrictEqual([CLOSED, CLOSED]);
  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
});

test("[EXT-8] a view torn down before its handshake ends answers {}, connect rejects, and it sends nothing more", async () => {
  const made = await opening();
  const outcome = made.connecting.catch((error: unknown) => error);
  const answer = await made.host.ask(UI_TEARDOWN, { reason: "closed" });
  await admit(made);

  expect(answer).toStrictEqual({ jsonrpc: "2.0", id: "host-1", result: {} });
  expect(await outcome).toStrictEqual(new Error("The host tore the view down before it was connected."));
  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
});

test("[VIEW-10] a view that stops watching the threads hears no more of them", async () => {
  const { client, host } = await connected();
  const heard: ViewThreads[] = [];
  const stop = client.threads.watch((threads) => { heard.push(threads); });
  await host.send({ jsonrpc: "2.0", method: "agentpages/view/threads", params: { open: ["t1"] } });
  stop();
  await host.send({ jsonrpc: "2.0", method: "agentpages/view/threads", params: { open: ["t2"] } });

  expect(heard).toStrictEqual([{ open: ["t1"] }]);
});

test("[VIEW-11] [VIEW-12] a view tells the host which letters the viewer chose to comment on, and which thread they chose", async () => {
  const { client, host } = await connected();
  await host.unread();
  client.threads.compose({ anchor: { chars: ["a", "b"] }, tab: "t2", quote: "ab" });
  client.threads.select("t1");

  expect(await host.unread()).toStrictEqual([
    { jsonrpc: "2.0", method: "agentpages/comments/compose", params: { anchor: { chars: ["a", "b"] }, tab: "t2", quote: "ab" } },
    { jsonrpc: "2.0", method: "agentpages/comments/select", params: { threadId: "t1" } },
  ]);
});

test("[VIEW-10] a view hears which threads the host says are open, and nothing that is malformed", async () => {
  const { client, host } = await connected();
  const heard: ViewThreads[] = [];
  client.threads.watch((threads) => {
    heard.push(threads);
  });
  await host.send({ jsonrpc: "2.0", method: "agentpages/view/threads", params: { open: ["t1"], selected: "t1" } });
  await host.send({ jsonrpc: "2.0", method: "agentpages/view/threads", params: { open: "t1" } });

  expect(heard).toStrictEqual([{ open: ["t1"], selected: "t1" }]);
});
