import { connect, type LiveHandle } from "@agentpages/client";
import { type StoreLink, serve } from "@agentpages/host";
import { PROTOCOL_VERSION } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { counter, type ManualTimers, manualTimers } from "./support/bridge.ts";
import { inTurn } from "./support/client.ts";
import { createLine, type Line, wire } from "./support/line.ts";
import { ADVERTISED, ALICE, callEach, share, uuid, world, type World } from "./support/store.ts";
import { bytesOf, editing, linesIn, LIVE_PAGE, reading } from "./support/texts.ts";

interface Person {
  live: LiveHandle;
  /** The letters the person sees, by id, as a follower that only merges what it is told keeps them. */
  seen: Map<string, string>;
}

interface Meeting {
  target: World;
  timers: ManualTimers;
  /** The way to the Store. */
  line: Line;
  url: string;
}

const opened = async (): Promise<Meeting> => {
  const target = world();
  await callEach(target, LIVE_PAGE);
  return { target, timers: manualTimers(), line: createLine(), url: await share(target) };
};

const lay = (seen: Map<string, string>, bytes: Uint8Array): void => {
  linesIn(bytes).forEach((line) => {
    const [id = "", letter = ""] = line.split("=");
    seen.set(id, letter);
  });
};

/** A person who opens the page: a view in a host, both over the Store of the meeting. */
const joins = async ({ target, timers, line, url }: Meeting, key: number): Promise<Person> => {
  const [near, far] = wire();
  const principal = { kind: "viewer", subject: `viewer-${key}` } as const;
  const link: StoreLink = {
    host: (request) => line.ask(() => target.host({ ...request, principal })),
    view: (request) => line.ask(() => target.view({ ...request, principal })),
  };
  serve({ url, version: 1, capability: { version: PROTOCOL_VERSION, ...ADVERTISED }, access: "write", link, on: () => {}, intervalMs: 100 }, { port: far, timers, random: () => 0, id: counter(`host-${key}-`) });
  const opIds = counter();
  const { state } = await connect({ port: near, timers, clock: { now: () => 0 }, random: () => 0, opId: () => uuid(1000 * key + opIds()), report: () => {} });
  if (state === undefined) throw new Error("The client has no state.");
  const [live, seen] = [state.live({ collection: "texts", id: "a" }), new Map<string, string>()];
  live.follow({
    reset: (bytes) => {
      seen.clear();
      if (bytes !== null) lay(seen, bytes);
    },
    merge: (bytes) => {
      lay(seen, bytes);
    },
    current: () => {},
  });
  return { live, seen };
};

/** Lets everything on its way arrive. */
const rest = ({ timers, line }: Meeting): Promise<unknown> =>
  inTurn([1, 2, 3, 4], async () => {
    await line.quiet();
    timers.advance(100);
    await line.quiet();
  });

const textOf = ({ seen }: Person): string => {
  const lines = [...seen].map(([id, letter]) => `${id}=${letter}`);
  lines.sort();
  return lines.map((line) => line.slice(-1)).join("");
};

test("[LIVE-3] [LIVE-7] [STATE-21] two people and an agent write one live document at once, and everyone ends with all of it", async () => {
  const meeting = await opened();
  const people = [await joins(meeting, 1), await joins(meeting, 2)];
  await rest(meeting);
  const sent = people.map(({ live }, key) => live.merge(bytesOf(`${key}=${"h(".charAt(key)}`)));
  const edited = meeting.line.ask(() => meeting.target.edit({ input: editing(50, "!"), principal: ALICE }));
  await rest(meeting);
  const late = await joins(meeting, 3);
  await rest(meeting);
  const answer = await meeting.target.read({ input: reading(), principal: ALICE });

  expect([...(await Promise.all(sent)).map(({ ok }) => ok), (await edited).kind]).toStrictEqual([true, true, "result"]);
  expect([...people, late].map(textOf)).toStrictEqual(["h)(!", "h)(!", "h)(!"]);
  expect(answer).toMatchObject({ kind: "result", result: { answer: "h)(!", revision: 3 } });
});
