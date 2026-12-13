import type { Presence } from "@agentpages/client";
import type { HostCapability, JsonObject, Present } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { AT_REST, CAPABILITY, type Connected, connected, rest } from "./support/client.ts";

const WITH_PRESENCE: HostCapability = { ...CAPABILITY, presence: { maxDataBytes: 20, maxViews: 3 } };

const OTHERS = "agentpages/presence/others";

interface Cursor extends JsonObject {
  x: number;
}

const readCursor = ({ x }: JsonObject): Cursor | undefined => (typeof x === "number" ? { x } : undefined);

interface Meeting extends Connected {
  presence: Presence<Cursor>;
  /** Tells the view who else is here. */
  tell: (others: Present[]) => Promise<void>;
}

const meeting = async (): Promise<Meeting> => {
  const made = await connected(WITH_PRESENCE);
  const presence = made.client.presence?.(readCursor);
  if (presence === undefined) throw new Error("The client has no presence.");
  return { ...made, presence, tell: (others) => made.host.send({ jsonrpc: "2.0", method: OTHERS, params: { others } }) };
};

const at = (key: string, data: JsonObject): Present => ({ key, name: key.toUpperCase(), data });

test("[PRESENCE-1] a view tells its host what it shows, each time and without waiting for an answer", async () => {
  const { presence, host } = await meeting();
  presence.set({ x: 1 });
  presence.set({ x: 2 });

  expect(await host.unread()).toStrictEqual([1, 2].map((x) => ({ jsonrpc: "2.0", method: "agentpages/presence/set", params: { data: { x } } })));
});

test("[PRESENCE-7] a view throws for data of more than maxDataBytes, and sends nothing", async () => {
  const made = await meeting();

  expect(() => { made.presence.set({ x: 1, name: "far too long for it" }); }).toThrow(RangeError);
  expect(() => { made.presence.set({ x: 1, name: "far too long for it" }); }).toThrow(/maxDataBytes/u);
  expect(await rest(made)).toStrictEqual(AT_REST);
});

test("[PRESENCE-2] a follower is told of the others at once, and again whenever they change, until it cancels", async () => {
  const { presence, tell, host } = await meeting();
  const [early, late]: [Present[][], Present[][]] = [[], []];
  const cancel = presence.follow((others) => { early.push(others); });
  await tell([at("a", { x: 1 })]);
  await host.unread();
  presence.follow((others) => { late.push(others); });
  cancel();
  await tell([]);
  await host.unread();

  expect(early).toStrictEqual([[], [at("a", { x: 1 })]]);
  expect(late).toStrictEqual([[at("a", { x: 1 })], []]);
});

test("[PRESENCE-10] a page sees what it can read of the others, and leaves out a view that sent anything else", async () => {
  const { presence, tell, host } = await meeting();
  const seen: Present<Cursor>[][] = [];
  presence.follow((others) => { seen.push(others); });
  await tell([at("a", { x: 1, key: "b", name: "B" }), at("b", { x: "<b>" })]);
  await host.unread();

  expect(seen.at(-1)).toStrictEqual([at("a", { x: 1 })]);
});

test("[PRESENCE-2] a follower that throws is reported, and the others are told all the same", async () => {
  const { presence, tell, host, reported } = await meeting();
  const problem = new Error("The page broke.");
  const seen: number[] = [];
  presence.follow(() => { throw problem; });
  presence.follow(({ length }) => { seen.push(length); });
  await tell([at("a", { x: 1 })]);
  await host.unread();

  expect([seen, reported]).toStrictEqual([[0, 1], [problem, problem]]);
});

test.each([
  ["a list that is none", { method: OTHERS, params: { others: [{ key: "a" }] } }],
  ["another notification with a list", { method: "agentpages/presence/set", params: { others: [] } }],
])("[PRESENCE-2] a view takes no notice of %s", async (_name, message) => {
  const { presence, tell, host } = await meeting();
  const seen: number[] = [];
  presence.follow(({ length }) => { seen.push(length); });
  await tell([at("a", { x: 1 })]);
  await host.send({ jsonrpc: "2.0", ...message });
  await host.unread();

  expect(seen).toStrictEqual([0, 1]);
});

test("[EXT-3] a client whose host has no presence says nothing of it, and takes no notice of a list", async () => {
  const made = await connected();
  await made.host.send({ jsonrpc: "2.0", method: OTHERS, params: { others: [at("a", { x: 1 })] } });

  expect(made.client.presence).toBeUndefined();
  expect(await rest(made)).toStrictEqual(AT_REST);
});
